---
title: Ubuntu 24.04 源码安装 OpenCV 4.8.0
date: 2026-12-09T10:28:00+08:00
tags:
  - Ubuntu 24.04
  - OpenCV
  - 源码编译
categories:
  - Linux
---

在 Ubuntu 24.04 上用 apt 装到的 OpenCV 往往版本偏旧，想要指定的版本就得从源码编译。这篇记录我趟过的路：装依赖、克隆 4.8.0 源码与 contrib 模块、CMake 配置、编译安装，最后验证版本。

<!--more-->

## 安装依赖

编译前先把工具链和各类开发库装齐，缺哪样 CMake 配置阶段就会少编对应功能：

```bash
sudo apt update && sudo apt install -y \
build-essential cmake git pkg-config \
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
- `python3-dev python3-numpy`：生成 Python 绑定；
- `libtbb`：Intel 并行加速库；
- `libjpeg / libpng / libtiff`：常见图片格式支持；
- `libdc1394`：IEEE 1394 相机支持。

## 下载源码

`opencv` 是主仓库，`opencv_contrib` 是扩展模块仓库（里面是 SIFT、人脸、ximgproc 等非核心模块）。两边的版本必须完全一致，都锁定在 `4.8.0`：

```bash
cd ~
git clone --depth 1 --branch 4.8.0 https://github.com/opencv/opencv.git
git clone --depth 1 --branch 4.8.0 https://github.com/opencv/opencv_contrib.git
```

`--depth 1` 只拉取该 tag 的一次提交，不下载整个历史，能省不少时间。

{{< admonition tip "国内加速" >}}
GitHub 直连不稳时：主仓库可用 Gitee 官方镜像（有 `4.8.0` tag）：

```bash
git clone --depth 1 --branch 4.8.0 https://gitee.com/mirrors/OpenCV.git
```

contrib 在 Gitee 上没有镜像，给 URL 加个加速前缀即可：

```bash
git clone --depth 1 --branch 4.8.0 https://ghfast.top/https://github.com/opencv/opencv_contrib.git
```
{{< /admonition >}}

## 编译安装

新建 `build` 目录做独立构建，然后 CMake 配置：

```bash
cd opencv
mkdir build && cd build

cmake -D CMAKE_BUILD_TYPE=Release \
-D CMAKE_INSTALL_PREFIX=/usr/local \
-D OPENCV_EXTRA_MODULES_PATH=../../opencv_contrib/modules \
-D BUILD_EXAMPLES=OFF ..
```

三个关键参数：

- `CMAKE_BUILD_TYPE=Release`：发布模式，开了优化，性能比 Debug 好得多；
- `CMAKE_INSTALL_PREFIX=/usr/local`：安装位置，头文件进 `/usr/local/include`，库进 `/usr/local/lib`；
- `OPENCV_EXTRA_MODULES_PATH`：指向 contrib 的 `modules` 目录，这样扩展模块才会一起编进来；这里用相对路径 `../../opencv_contrib/modules`——当前在 `~/opencv/build`，往上两级回到 `~`，无论仓库放在哪个位置都不用改。

`BUILD_EXAMPLES=OFF` 关掉官方示例的编译，能明显缩短编译时间。

配置完看一眼输出末尾的版本号和模块列表，确认版本是 `4.8.0`、contrib 模块已被识别，再开始编译：

```bash {hl_lines=[1]}
make -j$(nproc)
sudo make install
sudo ldconfig
```

`make -j$(nproc)` 按核数并行编译，4.8.0 全量编完大约 20 分钟量级；`make install` 把库复制到安装目录；最后的 `ldconfig` 刷新动态链接器缓存，运行时才能找到装在 `/usr/local/lib` 的 `.so` 文件。

## 验证

OpenCV 自带一个版本小工具，直接运行：

```bash
opencv_version
```

<div style="background:#0d1117;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;">
  <div><span style="color:#3FB950">yzn@ubuntu</span><span style="color:#8B949E">:</span><span style="color:#0087FF">~</span><span style="color:#8B949E">$</span> <span style="color:#FFFFFF">opencv_version</span></div>
  <div><span style="color:#FFFFFF">4.8.0</span></div>
</div>

输出 `4.8.0` 就说明安装成功。写 C++ 项目时直接 `find_package(OpenCV REQUIRED)` 就能找到库——CMake 配置文件已装在 `/usr/local/lib/cmake/opencv4` 下。

{{< admonition warning "pkg-config 查不到不是坏了" >}}
OpenCV 4.x 默认不生成 pkg-config 文件（`OPENCV_GENERATE_PKGCONFIG` 默认 OFF），`pkg-config --modversion opencv4` 会报 not found，这不代表安装失败；确实需要 `.pc` 文件的话，在 CMake 配置时加 `-D OPENCV_GENERATE_PKGCONFIG=ON`。
{{< /admonition >}}
