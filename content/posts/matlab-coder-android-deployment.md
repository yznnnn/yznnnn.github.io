---
title: MATLAB 算法部署到 Android：MATLAB Coder + NDK + JNI 全流程
date: 2026-12-16T10:40:00+08:00
draft: false
tags:
  - MATLAB
  - Android
  - NDK
  - JNI
  - C++
---

MATLAB 是算法工程师的常用工具，它提供了丰富的信号处理、图像处理、控制理论等工具箱，但把算法工程化部署到 Android App 上是一个巨大的挑战：部署工程师需要理解算法细节，再用 Android 开发语言重新实现一遍；为了获得一致的输出、可接受的计算耗时，还要经历漫长的调试过程；一旦算法工程师对算法进行调整，整套流程又得重新进行一遍。
**能否让大家各自干好自己擅长的事，减少翻译摩擦？** 本文对简化这一流程做了探索和实践，提出一个基于 MATLAB Coder 的 NDK + JNI 集成方案：借助 MATLAB Coder 把 MATLAB 代码转换为 C/C++ 代码，再通过 NDK 和 JNI 集成进 Android App。
下面以包含直线拟合、滑动平均和异常点检测的数据分析小工具箱为例，完整走一遍从 MATLAB 函数改写、Coder 生成 C++ 源码到 NDK 交叉编译、JNI 桥接和 Kotlin 调用的全流程，完整示例工程见 GitHub：[yznnnn/matlab-to-android](https://github.com/yznnnn/matlab-to-android)。

<!--more-->

## 为什么走 MATLAB Coder

MATLAB 侧常见的部署工具是 MATLAB Compiler SDK，用 `deploytool` 可以把函数打成 jar 包给 Java 调用，但 jar 包运行时依赖 MATLAB Runtime（MCR），而 MATLAB Runtime 只提供 Windows、Linux、macOS 版本，并没有 Android 平台，打出来的 jar 在手机上直接跑不起来。

MATLAB Coder 走的是另一条路：把 MATLAB 语言子集翻译成可移植的 C/C++ 源码，生成结果不依赖 MATLAB Runtime，可以像普通 C++ 代码一样交给 Android NDK 交叉编译，再通过 JNI 暴露给 Kotlin/Java。整条链路是：

```text
MATLAB 函数 → MATLAB Coder 生成 C++ 源码 → NDK/CMake 交叉编译 → JNI 桥接 → Kotlin 调用
```

为什么不直接人工把算法翻译成 Kotlin 或 C++？有了大模型之后，让 Agent 翻译一遍也不难，但翻译只是一次性的，真正的成本在持续迭代：算法改一次，多份实现就得同步一次，还要重新验证数值一致。**MATLAB Coder 把这件事从「反复翻译」变成了「自动构建」**——MATLAB 源码是算法逻辑的唯一事实来源，生成的 C++ 只是构建产物，算法更新后重新生成、编译、验证即可；同时还能直接复用 MATLAB 在数值计算上的长期积累，再由目标平台编译器做原生优化。

这条路线也有明确的边界：需要 MATLAB 和 MATLAB Coder 的商业许可证；Coder 只支持 MATLAB 语言的一个子集，遇到不支持的函数或工具箱得改写入口函数或把计算部分拆出来；生成代码的可读性和调试体验不如手写代码；性能也不因「生成」而天然更快，JNI 数据拷贝和 JSON 序列化在高频实时场景下的开销需要单独评估。

一个通用的分工原则是：成熟的确定性工具能可靠完成的转换交给工具，大模型用在 JNI 封装、构建配置、测试用例这些需要理解与适配的环节。

本文实验环境：MATLAB R2023b（MATLAB Coder 23.2）、NDK 28.2.13676358、CMake 3.22.1，目标 ABI 为 `arm64-v8a`、最低 API 24。开始前需要本机有 MATLAB 和 MATLAB Coder 的许可证。

## MATLAB 侧：函数改写与代码生成

### 示例：数据分析小工具箱

选择三个互相独立、边界清晰的函数，每个函数最终对应一个静态库：

| 函数 | 输入 | 输出 | 覆盖点 |
| --- | --- | --- | --- |
| `fit_line(x, y)` | 两路等长数值向量 | 斜率、截距、判定系数 R² | 最小二乘、向量运算、多标量输出 |
| `moving_average(x, win)` | 数值向量、窗口长度 | 平滑后向量 | 手写循环、`mean`、变长向量输出 |
| `detect_outliers(x, k)` | 数值向量、阈值系数 | 异常点下标向量、异常点值向量 | `median` 内置函数、循环、双向量输出 |

三个函数都只接受数值数组和标量，不读文件、不画图，符合 MATLAB Coder 对入口函数的要求。

### 改写 MATLAB 函数

```matlab {title="fit_line.m"}
function [slope, intercept, r2] = fit_line(x, y)
% 最小二乘直线拟合 y = slope * x + intercept
% x, y : 等长数值向量
x = x(:);
y = y(:);
mx = mean(x);
my = mean(y);
sxx = sum((x - mx).^2);
sxy = sum((x - mx) .* (y - my));
slope = sxy / sxx;
intercept = my - slope * mx;
res = y - (slope * x + intercept);
ssRes = sum(res.^2);
ssTot = sum((y - my).^2);
r2 = 1 - ssRes / ssTot;
end
```

```matlab {title="moving_average.m"}
function y = moving_average(x, win)
% 居中滑动平均，win 为窗口长度，边界处自动收缩
% x   : 输入向量
% win : 窗口长度（正整数）
x = x(:);
n = numel(x);
y = zeros(n, 1);
half = floor(win / 2);
for i = 1:n
    lo = max(1, i - half);
    hi = min(n, i + half);
    y(i) = mean(x(lo:hi));
end
end
```

```matlab {title="detect_outliers.m"}
function [outIdx, outVal] = detect_outliers(x, k)
% 基于中位数与 MAD 的异常点检测：|x - median| > k * MAD
% x : 输入向量
% k : 阈值系数（越大越严格）
x = x(:);
n = numel(x);
med = median(x);
madVal = median(abs(x - med));
outIdx = zeros(n, 1);
outVal = zeros(n, 1);
count = 0;
for i = 1:n
    if madVal > 0 && abs(x(i) - med) > k * madVal
        count = count + 1;
        outIdx(count) = i;
        outVal(count) = x(i);
    end
end
outIdx = outIdx(1:count);
outVal = outVal(1:count);
end
```

几点改写上的经验：

- 入口参数只保留数值数组和标量，文件读写、绘图、界面交互都留在 App 侧；
- 用 `x(:)` 统一转成列向量，避免调用方传行向量时维度对不上；
- `detect_outliers` 先按 `n` 预分配再截断，比 `end+1` 动态扩容更可控；
- 阈值系数 `k` 和窗口长度 `win` 都作为参数传入，调整灵敏度不需要重新生成代码。

### 数值验证

先验证三个函数的数值输出，确认逻辑正确再进 Coder：

```matlab {title="check_toolbox.m"}
n = 60;
t = (1:n)';
x = t;
y = 2.5 * x + 1.2 + 3.0 * sin(1.7 * t + 0.5) + 1.5 * cos(0.63 * t);

[slope, intercept, r2] = fit_line(x, y);
fprintf('fit_line   : slope=%.4f intercept=%.4f r2=%.4f\n', slope, intercept, r2);

ys = moving_average(y, 5);
fprintf('moving_avg : y(20)=%.3f ys(20)=%.3f, y(30)=%.3f ys(30)=%.3f\n', ...
    y(20), ys(20), y(30), ys(30));

z = 50 + 2.0 * sin(2.3 * t) + 1.2 * cos(0.9 * t);
z(15) = z(15) + 25;
z(45) = z(45) - 30;
[idx, val] = detect_outliers(z, 5);
fprintf('outliers   : count=%d\n', numel(idx));
for j = 1:numel(idx)
    fprintf('  idx=%d val=%.3f\n', idx(j), val(j));
end
```

这里故意不用 `randn` 生成测试数据，而是用确定性的 `sin`/`cos` 公式，方便 App 侧用同样的公式构造出一模一样的输入。实测拟合结果为 `slope=2.5053`、`intercept=1.0819`、`r2=0.9969`；`moving_average` 把 y(20) 从 52.872 平滑到 52.127；`detect_outliers` 准确检出第 15（75.829）和第 45（19.212）两个异常点。

### 生成 C++ 源码

在 MATLAB 里配置一个 lib 代码生成任务，分别对三个函数执行 `codegen`：

```matlab {title="codegen_toolbox.m"}
cfg = coder.config('lib');
cfg.TargetLang = 'C++';
cfg.GenCodeOnly = true;
cfg.GenerateMakefile = false;
cfg.EnableAutoParallelization = false;  % 关闭自动并行化，避免生成 OpenMP 代码

argsTwoVec = {coder.typeof(0, [Inf 1]), coder.typeof(0, [Inf 1])};
argsVecScalar = {coder.typeof(0, [Inf 1]), 0};

codegen fit_line        -args argsTwoVec    -config cfg -d out/fit_line
codegen moving_average  -args argsVecScalar -config cfg -d out/moving_average
codegen detect_outliers -args argsVecScalar -config cfg -d out/detect_outliers
```

几个参数的含义：

- `coder.typeof(0, [Inf 1])` 声明输入是长度可变的 `double` 向量。如果只给一个具体的示例值（比如 `zeros(1000, 1)`），生成代码会把长度固定死为 1000，输入长度一变就会出错；
- `TargetLang = 'C++'` 让变长数组参数使用 C++ 的 `coder::array`，而不是 C 代码里的 `emxArray` 结构；
- `GenCodeOnly = true` 和 `GenerateMakefile = false` 只生成源码，编译交给后面的 NDK 工程。本机 MATLAB 只配置了 LCC（仅 C 编译器），开着生成 makefile 会报错 `The specified code generation target is configured to generate C++, but the C-only compiler, LCC, is the default compiler.`；
- `EnableAutoParallelization = false` 显式关闭自动并行化。该选项默认就是关闭的，关掉后生成的代码不会带 OpenMP 指令，Android 侧也就不需要额外链接 OpenMP 运行时。

`fit_line` 生成出来的文件结构如下：

{{< file-tree >}}
- name: out/fit_line
  type: dir
  children:
    - name: fit_line.cpp
      type: file
    - name: fit_line.h
      type: file
    - name: combineVectorElements.cpp
      type: file
    - name: combineVectorElements.h
      type: file
    - name: fit_line_data.h
      type: file
    - name: fit_line_initialize.cpp
      type: file
    - name: fit_line_initialize.h
      type: file
    - name: fit_line_terminate.cpp
      type: file
    - name: fit_line_terminate.h
      type: file
    - name: fit_line_types.h
      type: file
    - name: rtwtypes.h
      type: file
    - name: coder_array.h
      type: file
    - name: coder_bounded_array.h
      type: file
    - name: examples
      type: dir
    - name: interface
      type: dir
{{< /file-tree >}}

`moving_average` 还会多出 `moving_average_data.cpp` 以及 `rt_nonfinite`、`rtGetInf`、`rtGetNaN` 等运行时文件；`detect_outliers` 调用了 `median`，所以另外带有生成的 `median.cpp` 和 `quickselect.cpp`。集成进 App 时只需要目录根部的 `.cpp/.h`，`examples/` 是调用示例，`interface/` 是 MEX 与 API 包装。

三个函数的对外签名如下（摘自生成的 `.h`）：

```cpp {title="生成的函数签名"}
// fit_line.h
extern void fit_line(const coder::array<double, 1U> &x,
                     const coder::array<double, 1U> &y, double *slope,
                     double *intercept, double *r2);

// moving_average.h
extern void moving_average(const coder::array<double, 1U> &x, double win,
                           coder::array<double, 1U> &y);

// detect_outliers.h
extern void detect_outliers(const coder::array<double, 1U> &x, double k,
                            coder::array<double, 1U> &outIdx,
                            coder::array<double, 1U> &outVal);
```

规律很统一：Java 侧对应的数组参数都变成 `coder::array<double, 1U>`，标量直接传值，返回值通过引用参数或指针带回。`moving_average` 和 `detect_outliers` 的生成函数入口会自动调用 `*_initialize()`，`fit_line` 没有内部状态，生成代码里连初始化检查都没有；都不需要手动调用。

## Android 侧：NDK 集成与 JNI 调用

### NDK 与 CMake 集成

把生成的三个目录拷贝到 Android 工程 `src/main/cpp/algorithm/` 下，在模块级 `build.gradle` 里挂上 CMake：

```groovy {title="app/build.gradle"}
android {
    defaultConfig {
        minSdk 24
        externalNativeBuild {
            cmake {
                cppFlags "-std=c++17"
            }
        }
    }
    externalNativeBuild {
        cmake {
            path file("src/main/cpp/CMakeLists.txt")
            version "3.22.1"
        }
    }
}
```

`CMakeLists.txt` 按「一个算法一个静态库，最后链接进 JNI 动态库」组织：

```cmake {title="src/main/cpp/CMakeLists.txt"}
cmake_minimum_required(VERSION 3.22.1)
project(dsp_demo CXX)

set(CMAKE_CXX_STANDARD 17)
set(CODEGEN ${CMAKE_CURRENT_SOURCE_DIR}/algorithm)

# MATLAB Coder 生成的 rtwtypes.h 会 include tmwtypes.h，需要 MATLAB 的 extern/include
set(MATLAB_ROOT "C:/Program Files/MATLAB/R2023b" CACHE PATH "MATLAB installation root")

add_library(fit_line STATIC
    ${CODEGEN}/fit_line/fit_line.cpp
    ${CODEGEN}/fit_line/combineVectorElements.cpp
    ${CODEGEN}/fit_line/fit_line_initialize.cpp
    ${CODEGEN}/fit_line/fit_line_terminate.cpp)
target_include_directories(fit_line PUBLIC ${CODEGEN}/fit_line ${MATLAB_ROOT}/extern/include)
set_target_properties(fit_line PROPERTIES POSITION_INDEPENDENT_CODE ON)

add_library(moving_average STATIC
    ${CODEGEN}/moving_average/moving_average.cpp
    ${CODEGEN}/moving_average/moving_average_data.cpp
    ${CODEGEN}/moving_average/moving_average_initialize.cpp
    ${CODEGEN}/moving_average/moving_average_terminate.cpp
    ${CODEGEN}/moving_average/rt_nonfinite.cpp
    ${CODEGEN}/moving_average/rtGetInf.cpp
    ${CODEGEN}/moving_average/rtGetNaN.cpp)
target_include_directories(moving_average PUBLIC ${CODEGEN}/moving_average ${MATLAB_ROOT}/extern/include)
set_target_properties(moving_average PROPERTIES POSITION_INDEPENDENT_CODE ON)

add_library(detect_outliers STATIC
    ${CODEGEN}/detect_outliers/detect_outliers.cpp
    ${CODEGEN}/detect_outliers/detect_outliers_data.cpp
    ${CODEGEN}/detect_outliers/detect_outliers_initialize.cpp
    ${CODEGEN}/detect_outliers/detect_outliers_terminate.cpp
    ${CODEGEN}/detect_outliers/median.cpp
    ${CODEGEN}/detect_outliers/quickselect.cpp
    ${CODEGEN}/detect_outliers/rt_nonfinite.cpp
    ${CODEGEN}/detect_outliers/rtGetInf.cpp
    ${CODEGEN}/detect_outliers/rtGetNaN.cpp)
target_include_directories(detect_outliers PUBLIC ${CODEGEN}/detect_outliers ${MATLAB_ROOT}/extern/include)
set_target_properties(detect_outliers PROPERTIES POSITION_INDEPENDENT_CODE ON)

add_library(native-lib SHARED native-lib.cpp)
target_link_libraries(native-lib fit_line moving_average detect_outliers log)
```

两个容易踩的点：

- `rtwtypes.h` 内部 `#include "tmwtypes.h"`，这个头文件在 MATLAB 安装目录的 `extern/include` 下，漏掉会在编译时报 `'tmwtypes.h' file not found`；`MATLAB_ROOT` 定义为 CMake 缓存变量，默认值按需修改，也可通过 `-DMATLAB_ROOT=<路径>` 覆盖；
- 静态库要被链接进 `SHARED` 类型的 `native-lib`，每个静态库都要开 `POSITION_INDEPENDENT_CODE ON`。

用 Gradle 调用 CMake 和 NDK 工具链编译：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-16 12:16:20</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">yzn</span><span style="color:#69FF94">@</span><span style="color:#D787FF">DESKTOP-HQOPQI7</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~/project/matlab-to-android/android</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">$</span> <span style="color:#F8F8F2">./gradlew assembleDebug</span>
<span style="color:#5C6370">&gt; Task :app:buildCMakeDebug[arm64-v8a]</span>
<span style="color:#5C6370">&gt; Task :app:compileDebugKotlin</span>
<span style="color:#5C6370">&gt; Task :app:packageDebug</span>
<span style="color:#F8F8F2">&gt; Task :app:assembleDebug</span>
<span style="color:#69FF94">BUILD SUCCESSFUL in 22s</span></pre>

### JNI 桥接

JNI 层负责三件事：把 Java 的 `double[]` 转成 `coder::array`、调用生成的算法函数、把结果按统一 JSON 契约返回。示例代码用单头文件的 `nlohmann/json` 做序列化：

```cpp {title="src/main/cpp/native-lib.cpp"}
#include <jni.h>
#include <cmath>
#include <string>
#include <vector>
#include <exception>
#include <nlohmann/json.hpp>

#include "fit_line.h"
#include "moving_average.h"
#include "detect_outliers.h"

static double sane(double v) {
    return std::isfinite(v) ? v : 0.0;
}

static coder::array<double, 1U> toCoderArray(JNIEnv* env, jdoubleArray arr) {
    jsize len = env->GetArrayLength(arr);
    std::vector<double> v(len);
    env->GetDoubleArrayRegion(arr, 0, len, v.data());
    return coder::array<double, 1U>(v);
}

static nlohmann::json toJsonArray(const coder::array<double, 1U>& a) {
    nlohmann::json j = nlohmann::json::array();
    for (int i = 0; i < a.size(0); i++) j.push_back(sane(a[i]));
    return j;
}

static jstring errorJson(JNIEnv* env, const std::string& msg) {
    nlohmann::json j;
    j["ok"] = false;
    j["error"] = msg;
    return env->NewStringUTF(j.dump().c_str());
}

extern "C" {

JNIEXPORT jstring JNICALL
Java_com_example_dspdemo_NativeBridge_nativeFitLine(JNIEnv* env, jobject, jdoubleArray x, jdoubleArray y) {
    try {
        jsize nx = env->GetArrayLength(x);
        jsize ny = env->GetArrayLength(y);
        if (nx < 2 || nx != ny) {
            return errorJson(env, "x and y must have the same length and at least 2 points");
        }
        auto cx = toCoderArray(env, x);
        auto cy = toCoderArray(env, y);
        double slope = 0.0, intercept = 0.0, r2 = 0.0;
        fit_line(cx, cy, &slope, &intercept, &r2);
        if (!std::isfinite(slope) || !std::isfinite(intercept) || !std::isfinite(r2)) {
            return errorJson(env, "fit failed: x must contain at least two distinct values");
        }
        nlohmann::json j;
        j["ok"] = true;
        j["slope"] = slope;
        j["intercept"] = intercept;
        j["r2"] = r2;
        return env->NewStringUTF(j.dump().c_str());
    } catch (const std::exception& e) {
        return errorJson(env, e.what());
    } catch (...) {
        return errorJson(env, "unknown native exception");
    }
}

JNIEXPORT jstring JNICALL
Java_com_example_dspdemo_NativeBridge_nativeMovingAverage(JNIEnv* env, jobject, jdoubleArray x, jdouble win) {
    try {
        if (env->GetArrayLength(x) == 0) {
            return errorJson(env, "x is empty");
        }
        if (!std::isfinite(win) || win < 1.0) {
            return errorJson(env, "win must be >= 1");
        }
        auto cx = toCoderArray(env, x);
        coder::array<double, 1U> y;
        moving_average(cx, win, y);
        nlohmann::json j;
        j["ok"] = true;
        j["y"] = toJsonArray(y);
        return env->NewStringUTF(j.dump().c_str());
    } catch (const std::exception& e) {
        return errorJson(env, e.what());
    } catch (...) {
        return errorJson(env, "unknown native exception");
    }
}

JNIEXPORT jstring JNICALL
Java_com_example_dspdemo_NativeBridge_nativeDetectOutliers(JNIEnv* env, jobject, jdoubleArray x, jdouble k) {
    try {
        if (env->GetArrayLength(x) == 0) {
            return errorJson(env, "x is empty");
        }
        if (!std::isfinite(k) || k < 0.0) {
            return errorJson(env, "k must be non-negative");
        }
        auto cx = toCoderArray(env, x);
        coder::array<double, 1U> idx, val;
        detect_outliers(cx, k, idx, val);
        nlohmann::json j;
        j["ok"] = true;
        j["idx"] = toJsonArray(idx);
        j["val"] = toJsonArray(val);
        return env->NewStringUTF(j.dump().c_str());
    } catch (const std::exception& e) {
        return errorJson(env, e.what());
    } catch (...) {
        return errorJson(env, "unknown native exception");
    }
}

}
```

几个细节：

- 从 Java 数组取数据用 `GetDoubleArrayRegion` 一次拷进 `std::vector`，比 `GetDoubleArrayElements` + `Release*` 调用更少，也不存在忘记释放的风险；
- Kotlin `object` 里的 `external` 方法是单例对象上的实例方法，JNI 第二个参数对应 `jobject`；只有给方法加了 `@JvmStatic` 时才对应静态方法的 `jclass`；
- 每个 JNI 方法都用 `try/catch`（含 `catch (...)`）包住，把 C++ 异常转成 `{"ok":false,"error":"..."}`，避免异常穿透 JNI 边界直接把 App 带崩；同时在入口校验参数、用 `sane()` 把非有限值转成 0，避免 NaN 序列化成 `null` 让 Kotlin 侧解析抛异常；
- JNI 符号名严格按 `Java_<包名>_<类名>_<方法名>` 生成，包名里的点换成下划线。

用 `sane()` 把非有限值统一转成 0 是为了让示例的 JSON 契约保持简单；严格来说，无效结果和真实的 0 语义不同，生产接口更适合把无效值标记成 `null` 或返回错误码，避免调用方把计算失败当成正常结果。

### Kotlin 调用

Kotlin 侧声明同名 `external` 方法和加载库的入口：

```kotlin {title="NativeBridge.kt"}
package com.example.dspdemo

import org.json.JSONObject

object NativeBridge {
    init {
        try {
            System.loadLibrary("native-lib")
        } catch (t: Throwable) {
            // 加载失败不在单例初始化时抛出，调用时由 safeCall 转成错误 JSON
        }
    }

    private external fun nativeFitLine(x: DoubleArray, y: DoubleArray): String
    private external fun nativeMovingAverage(x: DoubleArray, win: Double): String
    private external fun nativeDetectOutliers(x: DoubleArray, k: Double): String

    fun fitLine(x: DoubleArray, y: DoubleArray): String = safeCall { nativeFitLine(x, y) }
    fun movingAverage(x: DoubleArray, win: Double): String = safeCall { nativeMovingAverage(x, win) }
    fun detectOutliers(x: DoubleArray, k: Double): String = safeCall { nativeDetectOutliers(x, k) }

    private inline fun safeCall(block: () -> String): String =
        try {
            block()
        } catch (t: Throwable) {
            JSONObject()
                .put("ok", false)
                .put("error", t.message ?: t.javaClass.simpleName)
                .toString()
        }
}
```

`external` 方法统一加 `private`，对外只暴露一层带 `try/catch` 的包装：库加载失败或 native 调用抛异常时都转成 `{"ok":false,...}`，不会把异常抛到 UI 层。

调用时构造输入、解析 JSON：

```kotlin
val n = 60
val t = DoubleArray(n) { (it + 1).toDouble() }
val x = t
val y = DoubleArray(n) {
    2.5 * x[it] + 1.2 + 3.0 * sin(1.7 * t[it] + 0.5) + 1.5 * cos(0.63 * t[it])
}

val fit = JSONObject(NativeBridge.fitLine(x, y))
if (fit.optBoolean("ok")) {
    val slope = fit.getDouble("slope")
    val intercept = fit.getDouble("intercept")
    val r2 = fit.getDouble("r2")
}

val moved = JSONObject(NativeBridge.movingAverage(y, 5.0))
val ys = moved.getJSONArray("y")

val z = DoubleArray(n) { 50.0 + 2.0 * sin(2.3 * t[it]) + 1.2 * cos(0.9 * t[it]) }
z[14] += 25.0
z[44] -= 30.0
val out = JSONObject(NativeBridge.detectOutliers(z, 5.0))
val idx = out.getJSONArray("idx")
val valArr = out.getJSONArray("val")
```

示例 App 用和上节 MATLAB 脚本完全相同的输入数据调用这三个接口，真机运行效果如下，界面上的拟合参数、平滑示例值和异常点与 MATLAB 输出一致（按显示精度）：

{{< image src="/images/matlab-coder-android/app-screen.png" width="320" alt="真机运行效果：拟合直线、滑动平均与异常点检测" caption="真机运行效果：三个算法均由 libnative-lib.so 的 JNI 接口计算" >}}

这里的对照是同一组确定性输入的端到端人工核对，覆盖的是正常路径。如果算法进入频繁迭代，更省心的做法是把对照自动化：MATLAB 侧批量生成输入和参考输出，测试侧逐个比较绝对误差和相对误差，并补上空数组、单元素、NaN/Inf 等边界用例，每次重新生成代码后都跑一遍。

## 踩坑记录

- **`tmwtypes.h` 找不到**：生成的 `rtwtypes.h` 依赖 MATLAB 安装目录的 `extern/include`，CMake 里必须显式加这个 include 目录；
- **变长输入不能只用示例值声明**：`-args` 里要写 `coder.typeof(0, [Inf 1])`，只传 `zeros(1000,1)` 会把维度固定为 1000；
- **MATLAB 未配置 C++ 编译器**：`TargetLang='C++'` 且生成 makefile 时会因默认编译器是 LCC 而失败，设 `GenerateMakefile=false` 只生成源码即可；
- **`codegen -d` 的参数按字面量处理**：写成 `-d outDir` 或拼接表达式时不会按变量求值，会生成名为 `outDir` 的目录，路径要写完整字面量；
- **静态库链接进动态库**：每个 Coder 生成的静态库加 `POSITION_INDEPENDENT_CODE ON`；
- **`codegen -d` 会覆盖输出目录**：不要在生成目录里直接改代码，需要二次封装就另建 JNI 层或手写层；
- **NaN/Inf 的输出要清洗**：`nlohmann::json` 会把它写成 `null`，Kotlin 侧 `getDouble` 会直接抛异常，需要在 JNI 层统一把非有限值转成 0。
