---
title: Ubuntu 24.04 安装配置 code-server
date: 2026-12-14T09:00:00+08:00
draft: false
capitalize_titles: false
tags:
  - Ubuntu 24.04
  - code-server
  - VS Code
  - 远程开发
---

在 Linux 服务器上进行运维或开发工作时，基于官方的 Remote - SSH 扩展，VS Code 可以很方便地管理文件目录、执行终端命令。然而，每次连接时，本地与服务端的内核都会进行版本对齐，若不一致则服务端会自动下载，耗时长且有一定概率失败（取决于网络情况），连接体验非常差。
code-server 作为 VS Code 的 web 服务版，通过浏览器即可访问，使用体验与桌面端基本一致，在可访问的情况下无需任何额外配置与下载等待，运维体验非常好。
本文以 `v4.150.0` 为例，完整介绍了在 Ubuntu 24.04 上安装、配置、systemd 常驻、SSH 端口转发与访问验证的全流程。

<!--more-->

## 安装

### 一键脚本（推荐）

官方脚本会识别当前发行版：Debian / Ubuntu 系直接从 GitHub Release 下载对应的 deb 包，再交给 `dpkg` 安装。

```bash
curl -fsSL https://code-server.dev/install.sh | sh
```

安装过程的关键输出：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 10:44:37.210</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">15ff3d2d32db</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -fsSL https://code-server.dev/install.sh | sh</span>
<span style="color:#F8F8F2">Ubuntu 24.04.5 LTS</span>
<span style="color:#F8F8F2">Installing </span><span style="color:#69FF94">v4.150.0</span><span style="color:#F8F8F2"> of the amd64 deb package from GitHub.</span>
<span style="color:#5C6370">……（deb 下载进度略）……</span>
<span style="color:#F8F8F2">Unpacking code-server (4.150.0) ...</span>
<span style="color:#F8F8F2">Setting up code-server (4.150.0) ...</span>
<span style="color:#F8F8F2">deb package has been installed.</span>
<span style="color:#F8F8F2">To have systemd start code-server now and restart on boot:</span>
<span style="color:#69FF94">  sudo systemctl enable --now code-server@$USER</span></pre>

装完后的三个位置：

- `/usr/bin/code-server`：启动命令；
- `/usr/lib/code-server`：程序本体，自带 Node 运行时与 VS Code，不依赖系统 Node，占用约 600 MB 磁盘；
- `/usr/lib/systemd/system/code-server@.service`：systemd 模板单元，用于开机自启。

{{< admonition tip "国内加速" >}}
GitHub Release 下载慢时，可以加镜像前缀手动下载 deb，再本地安装：

```bash
wget https://ghfast.top/https://github.com/coder/code-server/releases/download/v4.150.0/code-server_4.150.0_amd64.deb
sudo dpkg -i code-server_4.150.0_amd64.deb
```
{{< /admonition >}}

### 手动安装 deb

需要锁定版本或走内网分发时，直接下载 deb 安装（按 CPU 架构选 `amd64` / `arm64`）：

```bash
# 下载与安装分两步，升级时替换版本号即可
wget https://github.com/coder/code-server/releases/download/v4.150.0/code-server_4.150.0_amd64.deb
sudo dpkg -i code-server_4.150.0_amd64.deb
```

## 配置

### 创建专用用户

code-server 自带完整终端，服务以哪个用户运行，浏览器里的终端就是谁的权限。建议建一个专用用户来跑，而不是图省事用 root——需要 root 权限的操作在终端里 `sudo` 即可：

```bash
sudo adduser coder
```

### 首次启动生成配置

以 coder 身份在前台跑一次，code-server 会在其 home 下的 `~/.config/code-server/` 生成默认配置文件，并随机生成登录密码：

```bash
sudo -u coder code-server
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 10:46:54.677</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">15ff3d2d32db</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">sudo -u coder code-server</span>
<span style="color:#F8F8F2">[2026-12-14T02:46:54.677Z] info  </span><span style="color:#69FF94">Wrote default config file to /home/coder/.config/code-server/config.yaml</span>
<span style="color:#F8F8F2">[2026-12-14T02:46:54.773Z] info  code-server 4.150.0 1728082c60d40a36e4ded3a6f8e36432f4af3453</span>
<span style="color:#F8F8F2">[2026-12-14T02:46:54.773Z] info  Using user-data-dir /home/coder/.local/share/code-server</span>
<span style="color:#F8F8F2">[2026-12-14T02:46:54.780Z] info  Using config file /home/coder/.config/code-server/config.yaml</span>
<span style="color:#F8F8F2">[2026-12-14T02:46:54.780Z] info  HTTP server listening on </span><span style="color:#69FF94">http://127.0.0.1:8080/</span>
<span style="color:#F8F8F2">[2026-12-14T02:46:54.780Z] info    - Authentication is enabled</span>
<span style="color:#F8F8F2">[2026-12-14T02:46:54.780Z] info      - Using password from /home/coder/.config/code-server/config.yaml</span>
<span style="color:#F8F8F2">[2026-12-14T02:46:54.780Z] info    - Not serving HTTPS</span></pre>

`Ctrl+C` 停掉后查看配置（在 coder 的 home 下）：

```bash
cat /home/coder/.config/code-server/config.yaml
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 10:46:58.230</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">15ff3d2d32db</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">cat /home/coder/.config/code-server/config.yaml</span>
<span style="color:#F8F8F2">bind-addr: </span><span style="color:#69FF94">127.0.0.1:8080</span>
<span style="color:#F8F8F2">auth: password</span>
<span style="color:#F8F8F2">password: </span><span style="color:#69FF94">7a528aeb6fe2158cceba0ae2</span>
<span style="color:#F8F8F2">cert: false</span></pre>

四个配置项：

- `bind-addr`：监听地址，默认 `127.0.0.1:8080`，只有本机能访问（对外访问见下文 SSH 端口转发）；
- `auth`：认证方式，`password`（默认）或 `none`；
- `password`：登录密码，首次启动随机生成 24 位十六进制；
- `cert`：`false` 走 HTTP；设为 `true` 会在 `~/.local/share/code-server/` 下生成自签名证书并改用 HTTPS。

{{< admonition warning "安全提醒" >}}
- 默认监听 `127.0.0.1` 是刻意的安全设计，不要改成 `0.0.0.0` 直接对外，外部访问统一走 SSH 端口转发（见下文）；
- 密码只能写在配置文件里，或者通过 `$PASSWORD` 环境变量传入，命令行没有 `--password` 参数；
- `auth: none` 等于把带终端的 VS Code 完全敞开，只适合本机或 SSH 隧道场景；
- 密码登录自带限流：每分钟 2 次、每小时额外 12 次，暴力破解成本很高。
{{< /admonition >}}

### 开机自启

deb 包自带 systemd 模板单元，实例名就是运行用户（实例名 = 运行用户 = 权限边界）：

```ini {title="/usr/lib/systemd/system/code-server@.service"}
[Unit]
Description=code-server
After=network.target

[Service]
Type=exec
ExecStart=/usr/bin/code-server
Restart=always
User=%i

[Install]
WantedBy=default.target
```

以 coder 启用（先停掉前台运行的 `code-server`，否则 8080 端口会被占用）：

```bash
sudo systemctl enable --now code-server@coder
```

服务以 coder 身份运行，读取的正是 `/home/coder/.config/code-server/config.yaml`。常用命令：

```bash
systemctl status code-server@coder        # 查看运行状态
journalctl -u code-server@coder -f        # 实时日志
sudo systemctl restart code-server@coder  # 改完配置后重启
```

## 访问

code-server 默认只监听 `127.0.0.1`，这是刻意的安全设计——它自带完整终端，直接暴露到公网等于把服务器交出去。官方推荐的首选访问方式就是 SSH 端口转发：复用服务器已有的 SSH 认证与加密，防火墙和安全组不用多开任何端口。

在本地机器上执行：

```bash
ssh -N -L 8080:127.0.0.1:8080 user@<服务器IP>
```

两个参数：

- `-L 8080:127.0.0.1:8080`：把本地的 8080 端口转发到服务器侧的 `127.0.0.1:8080`，冒号后的地址以服务器视角解析，所以写 `127.0.0.1` 而不是服务器的外网 IP；
- `-N`：不执行远程命令，只做端口转发。

本地 8080 被占用时换个端口即可，如 `-L 9090:127.0.0.1:8080`，浏览器访问 `http://localhost:9090`。另外，转发用的 SSH 账号与 code-server 的运行用户无关——隧道只是把本机端口接到服务器侧的 `127.0.0.1:8080`，任何能 SSH 登录服务器的账号都可以。

{{< admonition tip "长期使用" >}}
`ssh -N -L` 是前台进程，终端一关隧道就断。建议写进本地的 `~/.ssh/config`：

```text {title="~/.ssh/config"}
Host myserver
    HostName <服务器IP>
    User <用户名>
    LocalForward 8080 127.0.0.1:8080
    ServerAliveInterval 30
```

之后一条 `ssh -N myserver` 建隧道，`ServerAliveInterval 30` 每 30 秒发一次心跳保活；需要断线自动重连可用 `autossh` 替代 `ssh`。
{{< /admonition >}}

## 验证

### 版本检查

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 10:46:35.897</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">15ff3d2d32db</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">code-server --version</span>
<span style="color:#F8F8F2">4.150.0 1728082c60d40a36e4ded3a6f8e36432f4af3453 with Code 1.150.0</span></pre>

### HTTP 接口与登录

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 10:47:10.012</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">15ff3d2d32db</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/healthz</span>
<span style="color:#69FF94">200</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -i http://127.0.0.1:8080/ | head -2</span>
<span style="color:#F8F8F2">HTTP/1.1 302 Found</span>
<span style="color:#F8F8F2">Location: ./login</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s http://127.0.0.1:8080/login | grep '&lt;title&gt;'</span>
<span style="color:#F8F8F2">    &lt;title&gt;code-server login&lt;/title&gt;</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -c /tmp/jar -o /dev/null -w '%{http_code}\n' -d 'password=7a528aeb6fe2158cceba0ae2' http://127.0.0.1:8080/login</span>
<span style="color:#69FF94">302</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -b /tmp/jar -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/</span>
<span style="color:#69FF94">200</span></pre>

- `/healthz` 返回 200：服务存活；
- 未登录访问 `/` 返回 302，跳转到 `./login`，登录页标题是 `code-server login`；
- `-c` 把登录后的会话 Cookie 存下来，再带上它访问首页返回 200，说明密码认证与会话都正常。

### 浏览器访问

SSH 隧道建立后，在本地浏览器打开 `http://localhost:8080`，输入配置文件里的密码，就能看到完整的 VS Code 工作区：

{{< image src="/images/code-server/workbench.png" alt="登录后的 code-server 工作区" caption="登录后的 code-server 工作区（Docker 实测截图）" >}}

以上安装、首启配置与访问验证命令均在 Docker 的 Ubuntu 24.04 容器里实测；systemd 服务单元内容取自 deb 包内文件。

## 常见问题

- **转发后浏览器连不上**：先在服务器上执行 `curl -I http://127.0.0.1:8080/healthz` 确认服务存活，再检查本地 8080 端口是否被占用、SSH 是否连接成功；
- **忘记密码**：`cat /home/coder/.config/code-server/config.yaml`，里面存的就是明文密码；
- **端口被占用**：`ss -ltnp | grep 8080` 找到占用进程，或修改 `bind-addr` 换端口；
- **升级**：重跑一键脚本即可，配置、扩展与用户数据都在 coder 用户 home 的 `.config/code-server`、`.local/share/code-server` 下，不受影响。
