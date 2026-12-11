---
title: Ubuntu 24.04 源码编译安装 OpenCV 4.8.0
date: 2026-12-09T10:28:00+08:00
draft: false
tags:
  - Ubuntu 24.04
  - OpenCV
  - 源码编译
---

在Ubuntu系统中，通过 apt 安装的 OpenCV 版本由系统发行版本锁定（`24.04` 对应 `4.6.0`），如果想要安装指定版本的 OpenCV，只能通过源码编译安装。
本文以 `4.8.0` 为例，完整介绍了依赖安装、编译与验证的全流程。

<!--more-->

## 依赖安装

OpenCV 源码是 C++ 编写的，编译前要把工具链和各功能模块的开发库一并装齐。

```bash
sudo apt update && sudo apt install -y \
build-essential cmake git \
libgtk2.0-dev \
libavcodec-dev libavformat-dev libswscale-dev \
python3-dev python3-numpy \
libtbb-dev \
libjpeg-dev libpng-dev libtiff-dev libdc1394-dev
```

各项用途：

- `build-essential cmake`：编译工具链；
- `libgtk2.0-dev`：GUI 窗口支持，`imshow` 能弹窗靠它；
- `libav*`、`libswscale`：FFmpeg 相关，负责视频读写；
- `python3-dev python3-numpy`：Python 绑定相关依赖；
- `libtbb`：Intel 并行加速库；
- `libjpeg / libpng / libtiff`：常见图片格式支持；
- `libdc1394`：IEEE 1394 相机支持。

## 下载源码

完整的 OpenCV 环境包括核心模块（core、imgproc、dnn 等）和扩展模块（人脸、tracking、ximgproc 等），因此，需要同时下载 `opencv` 和 `opencv_contrib` 两个仓库（两边的版本必须完全一致，都锁定在 `4.8.0`）。

```bash
cd ~
# --depth 1 只拉该 tag 的一次提交，不下整个历史，省时
git clone --depth 1 --branch 4.8.0 https://github.com/opencv/opencv.git
git clone --depth 1 --branch 4.8.0 https://github.com/opencv/opencv_contrib.git
```

{{< admonition tip "国内加速" >}}
GitHub 直连不稳时换成下面两个地址：

```bash
# 主仓库走 Gitee 官方镜像（有 4.8.0 tag）
git clone --depth 1 --branch 4.8.0 https://gitee.com/mirrors/OpenCV.git
# contrib 没有 Gitee 镜像，加 ghfast 前缀转发
git clone --depth 1 --branch 4.8.0 https://ghfast.top/https://github.com/opencv/opencv_contrib.git
```
{{< /admonition >}}

## 编译安装

完成源码下载后，创建 `build` 目录做独立构建，然后 CMake 配置：
```bash
cd opencv
mkdir build && cd build

cmake -D CMAKE_BUILD_TYPE=Release \
-D CMAKE_INSTALL_PREFIX=/usr/local \
-D OPENCV_EXTRA_MODULES_PATH=../../opencv_contrib/modules \
-D BUILD_EXAMPLES=OFF \
-D PYTHON3_NUMPY_INCLUDE_DIRS=/usr/lib/python3/dist-packages/numpy/core/include ..
```

参数解释：

- `CMAKE_BUILD_TYPE=Release`：发布模式，开了优化，性能比 Debug 好得多；
- `CMAKE_INSTALL_PREFIX=/usr/local`：安装位置，头文件进 `/usr/local/include`，库进 `/usr/local/lib`；
- `OPENCV_EXTRA_MODULES_PATH`：指向 contrib 的 `modules` 目录，这样扩展模块才会一起编进来；这里用相对路径 `../../opencv_contrib/modules`——当前在 `~/opencv/build`，往上两级回到 `~`，无论仓库放在哪个位置都不用改；
- `BUILD_EXAMPLES=OFF`：关掉官方示例的编译，能明显缩短编译时间；
- `PYTHON3_NUMPY_INCLUDE_DIRS`：指定 NumPy 的头文件目录。Ubuntu 24.04 的 `python3-numpy` 未提供 OpenCV 4.8.0 自动探测时使用的 `numpy.distutils`，不指定该目录会跳过 Python 绑定；只使用 C++ 时可以省略这个参数。

配置完看一眼输出末尾的版本号和模块列表，确认版本是 `4.8.0`、contrib 模块已被识别：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-09 10:26:05.586</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">da265d086262</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~/opencv/build</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">cmake -D CMAKE_BUILD_TYPE=Release -D CMAKE_INSTALL_PREFIX=/usr/local -D OPENCV_EXTRA_MODULES_PATH=../../opencv_contrib/modules -D BUILD_EXAMPLES=OFF -D PYTHON3_NUMPY_INCLUDE_DIRS=/usr/lib/python3/dist-packages/numpy/core/include ..</span>
<span style="color:#5C6370">……（前面几屏的检测过程输出略）……</span>
<span style="color:#F8F8F2">--</span>
<span style="color:#F8F8F2">-- General configuration for OpenCV </span><span style="color:#69FF94">4.8.0</span><span style="color:#F8F8F2"> =====================================</span>
<span style="color:#F8F8F2">--   Version control:               </span><span style="color:#69FF94">4.8.0</span>
<span style="color:#F8F8F2">--</span>
<span style="color:#F8F8F2">--   Extra modules:</span>
<span style="color:#F8F8F2">--     Location (extra):            /root/opencv_contrib/modules</span>
<span style="color:#F8F8F2">--     Version control (extra):     4.8.0</span>
<span style="color:#F8F8F2">--</span>
<span style="color:#F8F8F2">--   OpenCV modules:</span>
<span style="color:#F8F8F2">--     To be built:                 aruco bgsegm calib3d ccalib core datasets dnn dnn_objdetect dnn_superres dpm </span><span style="color:#69FF94">face</span><span style="color:#F8F8F2"> features2d flann fuzzy gapi hfs highgui img_hash imgcodecs imgproc intensity_transform line_descriptor ml mcc objdetect optflow phase_unwrapping photo plot quality rapid rgbd saliency shape stereo stitching structured_light superres surface_matching text </span><span style="color:#69FF94">tracking</span><span style="color:#F8F8F2"> video videoio videostab xfeatures2d </span><span style="color:#69FF94">ximgproc</span><span style="color:#F8F8F2"> xobjdetect xphoto python3</span>
<span style="color:#69FF94">--   Configuring done (34.2s)</span></pre>

再开始编译：

```bash {hl_lines=[1]}
make -j$(nproc)    # 按核数并行编译，全量编完约 20 分钟
sudo make install  # 把库复制到安装目录
sudo ldconfig      # 刷新动态链接器缓存，运行时才能找到 /usr/local/lib 下的 .so
```

## 验证

### 快速验证

可以通过 `opencv_version` 命令直接查看版本号来验证是否安装成功：

```bash
opencv_version
```

<div style="background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;">
  <div style="white-space:nowrap;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-09 10:47:08.132</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">da265d086262</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span></div>
  <div style="white-space:nowrap;"><span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span></div>
  <div style="white-space:nowrap;"><span style="color:#D787FF">#</span> <span style="color:#F8F8F2">opencv_version</span></div>
  <div style="white-space:nowrap;"><span style="color:#F8F8F2">4.8.0</span></div>
</div>

输出 `4.8.0` 说明库已就位。

### 编译验证
为了验证其确实能在`C++`项目中使用，直接编写一个 demo 来走一遍 `find_package` 链路。

工程就两个源文件，`build/` 由 CMake 生成：

{{< file-tree >}}
- name: ocv-test
  type: dir
  children:
    - name: CMakeLists.txt
      type: file
    - name: main.cpp
      type: file
    - name: build
      type: dir
      children:
        - name: ocv-test
          type: file
{{< /file-tree >}}

```cpp {title="main.cpp"}
#include <opencv2/core.hpp>
#include <iostream>

int main() {
    std::cout << CV_VERSION << std::endl;
}
```

```cmake {title="CMakeLists.txt"}
cmake_minimum_required(VERSION 3.10)
project(ocv-test)
find_package(OpenCV REQUIRED)
add_executable(ocv-test main.cpp)
target_link_libraries(ocv-test ${OpenCV_LIBS})
```

```bash
cmake -B build -S . && cmake --build build && ./build/ocv-test
```

<div style="background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;">
  <div style="white-space:nowrap;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-09 10:52:41.704</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">da265d086262</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span></div>
  <div style="white-space:nowrap;"><span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~/ocv-test</span><span style="color:#0087FF">]</span></div>
  <div style="white-space:nowrap;"><span style="color:#D787FF">#</span> <span style="color:#F8F8F2">./build/ocv-test</span></div>
  <div style="white-space:nowrap;"><span style="color:#F8F8F2">4.8.0</span></div>
</div>

程序编译链接成功并打印出版本，头文件、库和 CMake 配置就都验证到了。写 C++ 项目时直接 `find_package(OpenCV REQUIRED)` 就能找到库——CMake 配置文件已装在 `/usr/local/lib/cmake/opencv4` 下。
