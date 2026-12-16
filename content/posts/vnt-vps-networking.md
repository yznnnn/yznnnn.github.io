---
title: 基于 VNT 搭建虚拟局域网
date: 2026-12-15T11:36:28+08:00
draft: false
capitalize_titles: false
tags:
  - 异地组网
  - VNT
  - 内网穿透
  - 云服务器
  - Docker
---


VNT 是一个 Rust 编写的开源内网穿透工具，用于将位于不同网络的设备组成一个虚拟局域网，支持 TCP(TLS)、QUIC、WSS 加密接入与节点间端到端加密。
本文以自建 `vnts2 v2.0.9` 服务端为例，完整介绍了云服务器部署、配置文件编写、systemd 常驻、多平台客户端接入与安全加固的全流程。

<!--more-->

## VNT 是什么

[VNT](https://github.com/vnt-dev/vnt) 是一款 Rust 编写的开源异地组网工具：设备加入后获得一个虚拟 IP，不同网络里的设备就能像在同一局域网内互相访问，适用于远程桌面、访问 NAS、联机游戏等场景。网络条件允许时设备之间 P2P 直连，打洞失败则回落到服务端中继，服务端只负责注册、协调与转发。

2.0 对核心做了整体重构，与 1.0 的协议互不兼容——网上旧教程里的 `vnt-cli`、`vnts 1.x` 配置并不适用于 2.0，本文统一以 2.0 版本为准。各程序的分工：

| 程序 | 版本（下载） | 角色 | 适用场景 |
| --- | --- | --- | --- |
| `vnts2` | [v2.0.9](https://github.com/vnt-dev/vnts/releases) | 服务端 | 部署在云服务器上，负责设备注册、协调打洞与中继转发 |
| `vnt2_cli` | [v2.0.13](https://github.com/vnt-dev/vnt/releases) | 客户端（命令行） | Linux 服务器、NAS、脚本化部署 |
| `vnt2_web` | [v2.0.13](https://github.com/vnt-dev/vnt/releases) | 客户端（网页管理） | 无桌面环境，通过浏览器操作 |
| `vnt2_ctrl` | [v2.0.13](https://github.com/vnt-dev/vnt/releases) | 客户端控制台 | 查询/管理本机后台运行的 `vnt2_cli` |
| VNT 桌面客户端 | [2.0.13](https://github.com/vnt-dev/vnt/releases) | 客户端（图形界面） | Windows 开箱即用 |
| VNT Android | [v2.0.13](https://github.com/vnt-dev/VntApp/releases) | 客户端（手机） | APK 安装，手机加入虚拟网络 |

以上均为撰写时的最新稳定版，架构覆盖很全，Linux 工具包从 x86_64、ARM64、ARMv7 到 MIPS 都有预编译产物，Windows/macOS/FreeBSD 亦然。

全文示例统一使用以下样例值（均为演示凭据，动手时替换成自己的）：

| 项 | 样例值 |
| --- | --- |
| 服务端地址 | `vpn.example.com`（示例域名，替换为你自己的服务器域名或 IP） |
| 组网编号 | `vnt-demo` |
| 组网密码 | `Demo-Pass-2026!` |
| 管理员账户 | `admin` / `Demo-Admin-2026!` |

## 服务端部署

### 下载与目录

在一台有公网 IP 的云服务器上（本文以 Linux x64 为例），把服务端二进制放进独立目录：

```bash
sudo mkdir -p /opt/vnts && cd /opt/vnts
sudo wget https://github.com/vnt-dev/vnts/releases/download/v2.0.9/vnts2-x86_64-unknown-linux-musl-v2.0.9 -O vnts2
sudo chmod +x vnts2
```

二进制是 musl 静态编译，不依赖系统共享库，主流发行版扔上去就能跑。

{{< admonition tip "国内加速" >}}
GitHub Release 下载慢时，在原始 URL 前加镜像前缀：

```bash
sudo wget https://ghfast.top/https://github.com/vnt-dev/vnts/releases/download/v2.0.9/vnts2-x86_64-unknown-linux-musl-v2.0.9 -O vnts2
```
{{< /admonition >}}

### 生成并编写配置文件

无参数启动会输出一份默认配置，官方也提供了直接生成示例的方式：

```bash
./vnts2 --conf-example > config.toml
```

示例配置覆盖了全部可选字段。实际组网只需要改其中几项，下面是一份生产可用的最小配置：

```toml {title="/opt/vnts/config.toml"}
# 客户端接入监听：TCP/WSS 走 TCP 29872，QUIC 走 UDP 29872
tcp_bind = "[::]:29872"
quic_bind = "[::]:29872"
ws_bind = "[::]:29872"
# 默认虚拟网段：新建网络未指定网段时使用
network = "10.26.0.0/24"
# 网络编号白名单：只允许接入列出的编号，防陌生人蹭服
white_list = ["vnt-demo"]
# 虚拟 IP 租约：设备离线超过该秒数后 IP 被回收
lease_duration = 86400
# Web 管理端只监听本机，外部一律走 SSH 隧道访问
web_bind = "127.0.0.1:29871"
# 管理端登录凭据（样例值，务必换成独立账户与强密码）
username = "admin"
password = "Demo-Admin-2026!"
# 开启 SQLite 持久化，网络与设备信息重启不丢
persistence = true
```

几个字段的设计意图：

- `tcp_bind` / `quic_bind` / `ws_bind` 三个协议共用同一个端口号 `29872`（TCP 与 UDP 各一份），客户端按 `tcp://`、`quic://`、`wss://` 前缀选择接入方式，防火墙只需放行一个端口；
- TLS 证书不配置时会自动生成自签名证书（`cert`/`key` 两行从示例中删掉即可），启动日志会打印证书指纹；
- `white_list` 是私有化部署的第一道闸：不设置时任何人拿到服务器地址都能用任意编号建网，设置后只放行列出的编号；
- 示例配置里还有服务端互联（`peer_servers`）、IKEv2/IPsec、WireGuard 接入等可选段，本文不展开，需要时参考 `--conf-example` 的注释。

### 放行防火墙与安全组

云服务器控制台的安全组和系统防火墙放行 **TCP 29872 + UDP 29872**；管理端口 29871 不要对外开放（下文通过 SSH 隧道访问）。只打算用 TCP 系协议接入的话，可以只放行 TCP。

### systemd 常驻

写一个 unit（`cert`、`key`、数据库路径都按相对路径写在配置里，`WorkingDirectory` 决定它们的落盘位置，不要省略）：

```ini {title="/etc/systemd/system/vnts.service"}
[Unit]
Description=VNT Server (vnts2)
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=/opt/vnts
ExecStart=/opt/vnts/vnts2 --conf /opt/vnts/config.toml
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now vnts
```

### 首次启动验证

先在前台跑一次确认无误（`Ctrl+C` 停掉后再交给 systemd）：

```bash
cd /opt/vnts && ./vnts2 --conf config.toml
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-15 15:08:46.019</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">vnt-server</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">/opt/vnts</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">./vnts2 --conf config.toml</span>
<span style="color:#F8F8F2">INFO version: "2.0.9"</span>
<span style="color:#F8F8F2">INFO Create database</span>
<span style="color:#F8F8F2">INFO Initializing database pool </span><span style="color:#69FF94">sqlite://network_control.db</span>
<span style="color:#F8F8F2">INFO 自动创建证书,cert="cert.pem" ,key="key.pem"</span>
<span style="color:#F8F8F2">INFO Fingerprint: </span><span style="color:#69FF94">b2d7cfb09e4bc8dc…1a666526</span>
<span style="color:#F8F8F2">INFO TCP/WebSocket listening on: [::]:29872 (</span><span style="color:#69FF94">TLS</span><span style="color:#F8F8F2">)</span>
<span style="color:#F8F8F2">INFO QUIC listening on: [::]:29872</span>
<span style="color:#F8F8F2">INFO HTTP Server running at </span><span style="color:#69FF94">http://127.0.0.1:29871</span></pre>

四个检查点都对上了：数据库落盘、证书自动生成并输出指纹、两个 29872 监听就绪、管理端只绑在 `127.0.0.1`。此时的目录结构：

{{< file-tree >}}
- name: /opt/vnts
  type: dir
  children:
    - name: vnts2
      type: file
    - name: config.toml
      type: file
    - name: cert.pem
      type: file
    - name: key.pem
      type: file
    - name: network_control.db
      type: file
{{< /file-tree >}}

{{< admonition warning "证书指纹" >}}
启动日志里的 `Fingerprint` 值记下来。客户端接入默认不校验服务端证书（`cert_mode = "skip"`），要防伪造服务端攻击，可在客户端配置 `cert_mode = "finger:<指纹>"`，见后文安全加固。
{{< /admonition >}}

### 管理 Web 控制台

管理端监听在 `127.0.0.1:29871`，从本地机器建一条 SSH 隧道访问：

```bash
ssh -N -L 29871:127.0.0.1:29871 user@vpn.example.com
```

本地浏览器打开 `http://localhost:29871`，用配置文件里的 `username`/`password` 登录。核心操作三步：

1. **新增网络**：选「组网设备组」，填写网络编号（`vnt-demo`）、虚拟网关（如 `10.26.0.1`）与掩码位数（如 `24`）。公开组允许新设备自行注册，私有组要求先在设备列表登记设备 ID；
2. **查看设备**：客户端接入后，设备会出现在网络详情里，分配到的虚拟 IP、在线状态一目了然；
3. **签发订阅**（可选）：在网络详情为每台设备生成订阅链接或二维码，客户端通过订阅导入全部接入参数，服务端还能在线改配置下发。

实测时用配置里的管理员凭据调登录接口，正常签发会话令牌：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-15 11:26:50.104</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">vnt-server</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">wget -qO- --header=&#x27;Content-Type: application/json&#x27; --post-data=&#x27;{&quot;username&quot;:&quot;admin&quot;,&quot;password&quot;:&quot;Demo-Admin-2026!&quot;}&#x27; http://127.0.0.1:29871/api/login</span>
<span style="color:#F8F8F2">{&quot;code&quot;:</span><span style="color:#69FF94">200</span><span style="color:#F8F8F2">,&quot;msg&quot;:&quot;success&quot;,&quot;data&quot;:{&quot;token&quot;:&quot;eyJ0eXAiOiJKV1QiLCJhbGciOi…&quot;}}</span></pre>

### 安全加固

私有化部署的价值在于「网络是我的，凭据也是我的」，以下几项逐条实测过：

**网络编号白名单**。服务端以 `white_list = ["vnt-demo"]` 启动后，白名单外的编号注册被直接拒绝：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#FF5C57">ERROR 注册失败: network_code &#x27;othernet&#x27; is not in white_list</span>
<span style="color:#FF5C57">ERROR network_code &#x27;othernet&#x27; is not in white_list</span></pre>

编号本身只是路由标识而非凭据：自建服务端时，接入闸门是白名单与组网密码，编号取 `vnt-demo` 这类可读值无妨；但用公共服务端时没有白名单保护，编号是唯一屏障，务必取 uuid 一类的长随机值，避免与他人撞网。公开组不设密码时同理，编号被猜中即等于网络敞开。

**组网密码端到端加密**。`-p`/`password` 设置后，节点间数据采用 ChaCha20-Poly1305 加密，服务端只转发密文、无法解密通信内容——中继服务器再不可信，流量也是安全的。实测里给第四台设备填了错误密码：它照样能在服务端注册并拿到虚拟 IP，但 ping 全程 0 回包，**3 packets transmitted, 0 packets received, 100% packet loss**——密码不同等于进了另一个无法互通的世界。反过来提醒：不设密码的网，经过服务端中继的流量理论上是可读的。

**服务端证书校验**。客户端默认 `cert_mode = "skip"`，适合先跑通；生产建议把服务端启动日志里的指纹写进客户端配置：

```toml
cert_mode = "finger:b2d7cfb09e4bc8dcc14d2ea0f383cdc6094e74b3a1b4652d415f8bbf1a666526"
```

**默认关闭的信任开关**。客户端有四个默认关闭的开关，打开等于主动扩大信任面：`allow_ikev2` / `allow_wireguard` 会信任服务端注入的**明文** IPv4 数据（官方明确该路径不受节点间端到端加密保护），`allow_mapping` / `allow_reverse_proxy` 则把本机变成虚拟网里的映射出口、允许服务端经本机反代 TCP/UDP。只有确需对应能力（接入 WireGuard/IKEv2 设备、发布内网服务）时再打开——最小权限原则在虚拟网里同样适用。

**管理面收敛**。`web_bind` 锁在 `127.0.0.1`，外部访问只走 SSH 隧道；管理员账户独立于组网密码并使用强密码。这样即使 29872 被扫到，拿到的也只是「可接入性」，而不是管理权。

## 客户端接入

所有客户端都只需三个要素：**服务端地址**（`tcp://vpn.example.com:29872`）、**组网编号**（`vnt-demo`，相同编号的设备进同一个网）、**组网密码**（`Demo-Pass-2026!`，设置了密码的网必须填同样的值）。服务端地址可按需换成 `quic://` 或 `wss://` 前缀。

### Windows

从 [vnt Releases](https://github.com/vnt-dev/vnt/releases) 下载 `VNT.Desktop_2.0.13_windows_x64-setup.exe`（或 MSI）安装。新建组网配置只填两项：组网编号与服务端地址，有密码的网再填密码，点击启动即完成组网。创建虚拟网卡需要管理员权限，右键「以管理员身份运行」。

不想装图形界面（Windows Server、脚本化场景）也可以用工具包：Releases 提供 Windows x64 / x86 / ARM64 的 ZIP（另有 Win7 SP1 预览版构建），解包即得 `vnt2_cli.exe`、`vnt2_ctrl.exe`、`vnt2_web.exe`，命令、参数与配置文件和 Linux 完全一致；TUN 网卡基于 wintun 实现，若启动报缺 dll，从 [wintun.net](https://www.wintun.net/) 下载对应架构的 `wintun.dll` 放到同目录即可。同样需要管理员权限运行，开机自启用任务计划程序挂一条启动命令即可。

### Linux / NAS

下载并解包客户端工具包：

```bash
sudo mkdir -p /opt/vnt && cd /opt/vnt
sudo wget https://github.com/vnt-dev/vnt/releases/download/v2.0.13/vnt2-x86_64-unknown-linux-musl-v2.0.13.zip -O vnt2.zip
sudo unzip vnt2.zip && sudo chmod +x vnt2_cli vnt2_ctrl vnt2_web
```

命令行直接组网（创建 TUN 网卡需要 root）：

```bash
sudo ./vnt2_cli -n vnt-demo -p "Demo-Pass-2026!" -s tcp://vpn.example.com:29872 --device-name office-pc --device-id office-pc-01 --rtx --fec --compress
```

参数说明：

- `-n`：组网编号，同网的设备必须一致；
- `-p`：组网密码，节点间数据以此做端到端加密；
- `-s`：服务端地址，协议前缀可换 `quic://`、`wss://`；
- `--device-name`：在服务端设备列表里显示的名字；
- `--device-id`：设备唯一标识，不填由机器特征自动生成。建议显式指定，避免系统重装或受限环境（如容器）里自动 ID 漂移导致换 IP；
- `--rtx` / `--fec` / `--compress`：QUIC 优化传输、FEC 前向纠错、LZ4 压缩，弱网环境（高丢包、高抖动）用一定带宽换稳定性，网络质量好可以去掉。

长期运行更推荐配置文件方式。`./vnt2_cli --conf-example > config.toml` 会生成带完整注释的示例，核心字段：

```toml {title="/opt/vnt/config.toml"}
# 组网编号（必填）
network_code = "vnt-demo"
# 服务端地址列表，可多填实现容灾/负载均衡
server = ["tcp://vpn.example.com:29872"]
# 组网密码（同网一致，缺省时节点间不加密）
password = "Demo-Pass-2026!"
# 弱网优化：QUIC 优化传输 / FEC 前向纠错 / LZ4 压缩（网络质量好时可关掉省带宽）
rtx = true
fec = true
compress = true
# 设备名称与设备 ID
device_name = "office-pc"
device_id = "office-pc-01"
```

```bash
sudo ./vnt2_cli --conf config.toml
```

同样写个 systemd unit 即可开机自启。组网后台运行时，用 `vnt2_ctrl` 查看状态：

```bash
./vnt2_ctrl info
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#F8F8F2">--- Application Information ---</span>
<span style="color:#F8F8F2">Server:                 tcp://vpn.example.com:29872 </span><span style="color:#69FF94">(Online 0ms)</span>
<span style="color:#F8F8F2">Last Connected Time:    2026-12-15 07:19:19</span>
<span style="color:#F8F8F2">Name:                   office-pc</span>
<span style="color:#F8F8F2">Id:                     office-pc-01</span>
<span style="color:#F8F8F2">Version:                2.0.13</span>
<span style="color:#F8F8F2">IP:                     </span><span style="color:#69FF94">10.26.0.2</span>
<span style="color:#F8F8F2">Total Clients:          2</span>
<span style="color:#F8F8F2">Online Clients:         2</span>
<span style="color:#F8F8F2">P2P Clients:            1</span>
<span style="color:#F8F8F2">Nat Type:               Symmetric</span>
<span style="color:#F8F8F2">Public Ipv4:            198.51.100.7</span></pre>

`P2P Clients: 1` 表示当前有一个对端走 P2P 直连，为 0 则说明流量在走服务端中继（打洞未成功会自动回落）；`Online 0ms` 表示与服务器会话健康。

**无桌面的 NAS 或路由器**：不方便开终端时，用工具包里的 `vnt2_web` 提供网页操作界面，启动时指定访问令牌：

```bash
./vnt2_web --token 自定义令牌
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#F8F8F2">INFO version: "2.0.13"</span>
<span style="color:#F8F8F2">INFO Web access token: </span><span style="color:#69FF94">自定义令牌</span>
<span style="color:#F8F8F2">INFO Web access URL: </span><span style="color:#69FF94">http://127.0.0.1:19099/?token=自定义令牌</span>
<span style="color:#F8F8F2">INFO HTTP API Listening on http://127.0.0.1:19099</span></pre>

浏览器打开带 `?token=` 的地址，在网页上添加组网配置并启动。默认只监听 `127.0.0.1`，远程访问请走 SSH 隧道，不要改绑 `0.0.0.0`。

### macOS

从 vnt Releases 下载对应架构的工具包（Apple Silicon 或 Intel），命令、参数与配置文件和 Linux 完全一致。

### Android

安装 [VntApp Releases](https://github.com/vnt-dev/VntApp/releases) 的 `VNT-Android-v2.0.13-universal.apk`，App 内同样填编号 + 服务端地址 + 密码三要素。

### 进阶能力速览

客户端配置文件注释里藏着一批进阶开关，按需取用：

- `device_mode = "no"`：无网卡模式，不创建 TUN、不需要管理员权限，仅提供流量出口与端口映射；
- `--ip` / `ip = "10.26.0.2/24"`：固定虚拟 IP；
- `input` / `output` / `subnet_mapping`：点对网配置，从家里访问整个办公网段；
- `port_mapping`：本地端口经虚拟网转发到对端服务，无需在对端监听公网；
- `--mtu`：链路上还有别的封装（PPPoE、再套一层 VPN）出现分片劣化时调整虚拟网卡 MTU；
- `--punch-model`：限定打洞协议（IPv4Tcp / IPv4Udp / IPv6Tcp / IPv6Udp），运营商封 UDP 的线路可强制走 TCP 打洞；
- `--turn`：为指定网段固定中继节点（填网关 IP 即强制走服务端中继），打洞结果抖动时锁定稳定路径；
- `--tunnel-addr`：固定 P2P 隧道监听端口，便于在路由器/防火墙上放行端口映射，提升打洞成功率；
- `--outbound-interface`：多网卡机器绑定对外通信的出口网卡；
- `--no-punch` / `--no-broadcast`：关闭自动打洞（显式 peer-address 仍可直连）/ 关闭广播组播转发，收敛隧道内无用流量；
- `--udp-stun` / `--tcp-stun`：自定义 STUN 服务器，默认内置了几个公共源。

## 实测：Docker 模拟三地组网

以上流程在本机用 Docker 验证过：三个容器 + 三条互相隔离的 bridge 网络，各自使用 RFC 5737 文档保留网段（公网侧 `203.0.113.0/24`、A 地 `198.51.100.0/24`、B 地 `192.0.2.0/24`），模拟「1 台云服务器 + 2 个异地网络」——三个网段在宿主机层面互不可达，服务端容器三网接入并在每个网络里都注册了 `vpn.example.com` 别名，充当所有客户端连到的「同一个公网地址」；客户端容器挂载 `/dev/net/tun` 以支持 TUN 网卡：

| 角色 | 网络 | 容器地址 | 虚拟 IP |
| --- | --- | --- | --- |
| vnts2 服务端 | vnt-cloud（公网侧 203.0.113.0/24） | 203.0.113.10 | 网关 10.26.0.1 |
| 客户端 A（office-pc） | vnt-home-a（198.51.100.0/24） | 198.51.100.20 | 10.26.0.2 |
| 客户端 B（home-nas） | vnt-home-b（192.0.2.0/24） | 192.0.2.20 | 10.26.0.3 |

两端客户端以 `tcp://vpn.example.com:29872` 接入同一编号 `vnt-demo`、同一组网密码，A 端额外启用 `--rtx --fec --compress` 弱网参数，注册日志：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-15 15:09:00.526</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">office-pc</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">vnt2_cli -n vnt-demo -p "Demo-Pass-2026!" -s tcp://vpn.example.com:29872 --device-name office-pc --device-id office-pc-01 --rtx --fec --compress</span>
<span style="color:#F8F8F2">INFO version: "2.0.13"</span>
<span style="color:#F8F8F2">INFO Single-server mode: performing normal registration</span>
<span style="color:#F8F8F2">INFO </span><span style="color:#69FF94">已连接服务器:tcp://vpn.example.com:29872</span>
<span style="color:#F8F8F2">INFO </span><span style="color:#69FF94">启动网络：10.26.0.2/24 (设备模式 tun)</span>
<span style="color:#F8F8F2">INFO IPC Listening on 127.0.0.1:11233</span>
<span style="color:#5C6370">……（home-nas 同样接入，虚拟 IP 10.26.0.3/24）……</span></pre>

随后在 A 上 ping B 的虚拟 IP，再把 B 当成一台 HTTP 服务器验证隧道上的真实业务流量：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#D787FF">#</span> <span style="color:#F8F8F2">ping -c 4 10.26.0.3</span>
<span style="color:#F8F8F2">64 bytes from 10.26.0.3: seq=0 ttl=64 time=</span><span style="color:#69FF94">1.711 ms</span>
<span style="color:#F8F8F2">64 bytes from 10.26.0.3: seq=1 ttl=64 time=</span><span style="color:#69FF94">0.834 ms</span>
<span style="color:#F8F8F2">64 bytes from 10.26.0.3: seq=2 ttl=64 time=</span><span style="color:#69FF94">1.032 ms</span>
<span style="color:#F8F8F2">64 bytes from 10.26.0.3: seq=3 ttl=64 time=</span><span style="color:#69FF94">30.663 ms</span>
<span style="color:#F8F8F2">--- 10.26.0.3 ping statistics ---</span>
<span style="color:#F8F8F2">4 packets transmitted, </span><span style="color:#69FF94">4 packets received, 0% packet loss</span></pre>

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#D787FF">#</span> <span style="color:#F8F8F2">wget -qO- http://10.26.0.3/</span>
<span style="color:#69FF94">VNT tunnel OK</span>
<span style="color:#F8F8F2">--- HTTP via tunnel OK ---</span></pre>

换协议也能接：第三个客户端改用 `quic://vpn.example.com:29872` 接入，正常拿到 `10.26.0.5/24`。A、B 两个容器在 STUN 探测下显示对称型 NAT，两条路径在实测中都出现过——打洞未成功时流量全程走服务端中继（首测 `P2P Clients: 0`），成功后直接计数（复测 `P2P Clients: 1`），切换对上层业务无感知。

## 常见问题

- **ping 不通对方**：按顺序核对组网编号、组网密码、服务端地址三者完全一致且均已启动；安全组确认放行 TCP + UDP 29872；防火墙拦截 ICMP 时改用实际业务（如 HTTP）验证；
- **Windows 提示需要管理员权限**：创建虚拟网卡必须管理员运行，桌面客户端与命令行同理；
- **打洞总失败**：对称型 NAT 或 UDP 被运营商限制时无法直连，流量会自动走服务端中继（功能不受损，延迟取决于服务器线路）；可在客户端配置自定义 `udp_stun`/`tcp_stun`，或改用 `--rtx`、`--fec` 改善弱网体验；
- **同一台机器跑两个客户端**：同一组网编号下桌面端与 `vnt2_cli` 会算出相同的设备 ID，服务端把后连上的当作同一设备踢掉先连的，表现为全网不通——一台机器一个编号只跑一个客户端，2.0 已改为直接拒绝第二个实例；
- **虚拟网段冲突**：默认网段 `10.26.0.0/24` 与本地网络冲突时，在服务端改 `network` 字段或用 `custom_nets` 为指定编号配置网段，客户端重连后自动获取新 IP；
- **日志提示 Failed to get system ID**：容器等取不到机器特征的环境会回退生成 ID，设备 IP 可能漂移，显式指定 `--device-id` 即可固定。

---

以上服务端启动、客户端注册、中继互通、QUIC 接入、白名单拒绝与错误密码隔离等结果，均在 Docker 容器模拟的多主机环境实测；桌面客户端与 Android 的接入步骤取自官方文档。
