---
title: Ubuntu 24.04 源码安装 Paho MQTT C++
date: 2026-12-09T11:43:00+08:00
draft: true
tags:
  - Ubuntu 24.04
  - MQTT
  - Paho
  - 源码编译
categories:
  - Linux
---

Paho MQTT C++ 是 Eclipse 官方的 MQTT 客户端库，apt 仓库里没有对应的开发包，要从源码编译。这篇记录我趟过的路：装依赖、克隆源码与子模块、CMake 配置、编译安装，最后写个小程序验证。

<!--more-->

## 安装依赖

```bash
sudo apt update && sudo apt install -y \
build-essential cmake git \
libssl-dev
```

各项用途：

- `build-essential cmake`：编译工具链；
- `libssl-dev`：OpenSSL 开发文件，C 库的 TLS 加密连接靠它。

## 下载源码

`paho.mqtt.cpp` 是 C++ 封装层，真正的协议实现在下层的 `paho.mqtt.c` 库里——它以 git 子模块的形式挂在仓库的 `externals/paho-mqtt-c` 目录下，克隆后要单独拉取：

```bash
cd ~
git clone https://github.com/eclipse/paho.mqtt.cpp.git
cd paho.mqtt.cpp
git checkout v1.4.1

git submodule init
git submodule update
```

`git submodule status` 可以确认子模块状态：`v1.4.1` 锁定的是与之配套的 `paho.mqtt.c` 提交（实测为 v1.3.13），`submodule update` 拉下来的就是正确版本，不用再手动对版本。

网络不稳时，URL 前面加 `https://ghfast.top/` 前缀走加速，参见 [Ubuntu 24.04 源码安装 OpenCV 4.8.0](/posts/opencv-ubuntu-source-install/) 的「国内加速」一节。

## 编译安装

```bash {hl_lines=[1]}
cmake -Bbuild -H. -DPAHO_WITH_MQTT_C=ON -DPAHO_BUILD_EXAMPLES=ON
sudo cmake --build build/ --target install
sudo ldconfig
```

三个关键参数：

- `PAHO_WITH_MQTT_C=ON`：连同子模块里的 `paho.mqtt.c` 一起编译安装，不用再手动装下层 C 库；
- `PAHO_BUILD_EXAMPLES=ON`：编译官方示例程序（`async_publish`、`ssl_publish` 等，会装进 `/usr/local/bin`）；
- `-Bbuild -H.`：指定构建目录与源目录，这是 CMake 的旧式写法，新写法是 `cmake -S . -B build`。

`cmake --build build/ --target install` 一条命令完成编译与安装：C++ 头文件进 `/usr/local/include/mqtt`，库进 `/usr/local/lib`（实测装了 C++ 的 `libpaho-mqttpp3.so.1.4.1` 与 C 的 `libpaho-mqtt3*.so.1.3.13`），CMake 配置文件进 `/usr/local/lib/cmake/PahoMqttCpp`；最后的 `ldconfig` 刷新动态链接器缓存，运行时才能找到这些 `.so` 文件。

## 验证

安装得对不对，直接实际运行一个 Demo 说话。测试工程一共就两个源文件，`build/` 由 CMake 生成：

{{< file-tree >}}
- name: mqtt-test
  type: dir
  children:
    - name: CMakeLists.txt
      type: file
    - name: main.cpp
      type: file
    - name: build
      type: dir
      children:
        - name: mqtt-test
          type: file
{{< /file-tree >}}

程序走公网 Broker 的收发回环——订阅一个主题，往同一主题发一条消息，再等它回来，头文件、库、CMake 配置、网络栈一次全验完：

```cpp {title="main.cpp" linenos=true}
#include <mqtt/async_client.h>
#include <iostream>
#include <string>

int main() {
    // 公共 Broker 匿名即可连接，任选其一：broker.emqx.io / test.mosquitto.org / broker.hivemq.com
    const std::string SERVER = "tcp://broker.emqx.io:1883";
    // 公共 Broker 上主题谁都能看到，名字别太通用
    const std::string TOPIC  = "dsh-blog/paho-demo";

    mqtt::async_client cli(SERVER, "dsh-blog-demo");
    cli.start_consuming();
    cli.connect()->wait();
    cli.subscribe(TOPIC, 1)->wait();

    cli.publish(TOPIC, "hello, mqtt over public broker")->wait();

    auto msg = cli.consume_message();
    if (msg)
        std::cout << "收到: " << msg->to_string() << std::endl;

    cli.disconnect()->wait();
}
```

```cmake {title="CMakeLists.txt"}
cmake_minimum_required(VERSION 3.10)
project(mqtt-test)
find_package(PahoMqttCpp REQUIRED)
add_executable(mqtt-test main.cpp)
target_link_libraries(mqtt-test PahoMqttCpp::paho-mqttpp3)
```

```bash
cmake -B build -S . && cmake --build build && ./build/mqtt-test
```

<div style="background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;">
  <div style="white-space:nowrap;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-09 11:52:18.320</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">da265d086262</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span></div>
  <div style="white-space:nowrap;"><span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~/mqtt-test</span><span style="color:#0087FF">]</span></div>
  <div style="white-space:nowrap;"><span style="color:#D787FF">#</span> <span style="color:#F8F8F2">./build/mqtt-test</span></div>
  <div style="white-space:nowrap;"><span style="color:#F8F8F2">收到: hello, mqtt over public broker</span></div>
</div>

自己发的消息原样回到订阅端，说明连接、订阅、发布、回调一整条链路都通了。
