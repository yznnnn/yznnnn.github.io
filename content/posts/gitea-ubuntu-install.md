---
title: Ubuntu 24.04 安装配置 Gitea 与 LFS
date: 2026-12-14T13:00:00+08:00
draft: false
capitalize_titles: false
tags:
  - Ubuntu 24.04
  - Gitea
  - Git
  - LFS
  - 自托管
---

Git 是地球上最流行的版本控制工具，用于存储、分享和协作开发代码，被广泛应用于软件开发中。
GitHub、GitLab、Gitee 等公有平台虽然开箱即用，然而代码托管在他人手中，隐私与可控性都要打折扣。
Gitea 是一个非常著名的基于 Go 语言实现的开源 Git 平台，支持跨平台自部署，内置的 LFS 服务还能把模型、数据集这类大文件移出仓库本体，对有隐私需求的个人开发者或中小型团队而言是一个很好的选择。
本文以 `v28.4.0` 为例，完整介绍了在 Ubuntu 24.04 上安装、配置、systemd 常驻、LFS 推拉与 MCP 接入验证的全流程。

<!--more-->

## 安装

### 安装 Gitea

Gitea 官方在 dl.gitea.com 提供各平台预编译二进制，没有依赖打包，下载后放进 `PATH` 即可。按 CPU 架构选 `linux-amd64` / `linux-arm64`：

```bash
# 下载与校验分两步，升级时替换版本号即可
wget https://dl.gitea.com/gitea/28.4.0/gitea-28.4.0-linux-amd64
wget https://dl.gitea.com/gitea/28.4.0/gitea-28.4.0-linux-amd64.sha256
sha256sum -c gitea-28.4.0-linux-amd64.sha256

chmod +x gitea-28.4.0-linux-amd64
sudo cp gitea-28.4.0-linux-amd64 /usr/local/bin/gitea
```

安装过程的关键输出：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:16:40.210</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -fLO https://dl.gitea.com/gitea/28.4.0/gitea-28.4.0-linux-amd64</span>
<span style="color:#5C6370">……（114 MB 下载进度略，实测直连峰值约 2 MB/s）……</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -fsSLO https://dl.gitea.com/gitea/28.4.0/gitea-28.4.0-linux-amd64.sha256</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">sha256sum -c gitea-28.4.0-linux-amd64.sha256</span>
<span style="color:#F8F8F2">gitea-28.4.0-linux-amd64: </span><span style="color:#69FF94">OK</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">chmod +x gitea-28.4.0-linux-amd64 &amp;&amp; cp gitea-28.4.0-linux-amd64 /usr/local/bin/gitea</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">gitea --version</span>
<span style="color:#F8F8F2">gitea version </span><span style="color:#69FF94">28.4.0</span><span style="color:#F8F8F2"> built with go1.27.4</span></pre>

装完后的格局很简单：程序本体就是 `/usr/local/bin/gitea` 一个文件；配置集中在 `/etc/gitea`，运行数据（SQLite、裸仓库、LFS 对象、日志）集中在 `/var/lib/gitea`，备份这两个目录即可整体迁移。

### 安装 gitea-mcp

Gitea 内核不含 MCP 服务——官方把 MCP Server 做成了独立项目 [gitea.com/gitea/gitea-mcp](https://gitea.com/gitea/gitea-mcp)，把仓库、文件、分支、工单、PR、Actions 等 48 个工具暴露给 MCP 客户端（Trae、Claude Desktop、Cursor 等）。它同样是单文件程序，下载校验后放进 `PATH`：

```bash
# 下载与校验分两步，升级时替换版本号即可（按 CPU 架构选 Linux_x86_64 / Linux_arm64）
wget https://gitea.com/gitea/gitea-mcp/releases/download/v1.13.0/gitea-mcp_Linux_x86_64.tar.gz
wget https://gitea.com/gitea/gitea-mcp/releases/download/v1.13.0/gitea-mcp_1.13.0_checksums.txt
grep Linux_x86_64 gitea-mcp_1.13.0_checksums.txt > target.sha256
sha256sum -c target.sha256

tar -xzf gitea-mcp_Linux_x86_64.tar.gz gitea-mcp
sudo cp gitea-mcp /usr/local/bin/
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:19:29.722</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">sha256sum -c target.sha256</span>
<span style="color:#F8F8F2">gitea-mcp_Linux_x86_64.tar.gz: </span><span style="color:#69FF94">OK</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">tar -xzf gitea-mcp_Linux_x86_64.tar.gz gitea-mcp &amp;&amp; cp gitea-mcp /usr/local/bin/</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">gitea-mcp -v</span>
<span style="color:#69FF94">1.13.0</span></pre>

它只是 Gitea HTTP API 的一个代理，约 4 MB，对文件系统没有数据权限要求；升级独立于 Gitea 本体，替换二进制后重启对应服务即可。

## 配置

### 创建专用用户 gitea

Gitea 拒绝以 root 运行（直接报 `Gitea is not supposed to be run as root`），服务以哪个用户运行，裸仓库与 LFS 文件的属主就是谁。运行用户与程序同名取 `gitea`，服务器上一眼可辨；将来开启 SSH 协议后，克隆地址前缀也会是 `gitea@`：

```bash
sudo adduser --system --shell /bin/bash --gecos 'Gitea Service' --group --disabled-password --home /home/gitea gitea
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:18:12.916</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">adduser --system --shell /bin/bash --gecos &apos;Gitea Service&apos; --group --disabled-password --home /home/gitea gitea</span>
<span style="color:#F8F8F2">info: Selecting UID from range 100 to 999 ...</span>
<span style="color:#F8F8F2">info: Selecting GID from range 100 to 999 ...</span>
<span style="color:#F8F8F2">info: Adding system user `gitea&apos; (</span><span style="color:#69FF94">UID 100</span><span style="color:#F8F8F2">) ...</span>
<span style="color:#F8F8F2">info: Adding new group `gitea&apos; (GID 102) ...</span>
<span style="color:#F8F8F2">info: Adding new user `gitea&apos; (UID 100) with group `gitea&apos; ...</span>
<span style="color:#F8F8F2">info: Creating home directory `/home/gitea&apos; ...</span></pre>

### 目录与最小配置

准备两组目录：`/var/lib/gitea` 归 `gitea`（运行数据），`/etc/gitea` 归 `root:gitea`（配置安全边界——`gitea` 需要写权限让 Gitea 自动补写密钥，root 持有最终控制权）：

```bash
sudo mkdir -p /etc/gitea /var/lib/gitea/{custom,data,log}
sudo chown -R gitea:gitea /var/lib/gitea
sudo chmod 750 /var/lib/gitea
sudo chown root:gitea /etc/gitea
sudo chmod 770 /etc/gitea
```

写入最小配置（`SECRET_KEY` 的生成见下一节）：

```ini {title="/etc/gitea/app.ini"}
RUN_MODE = prod
WORK_PATH = /var/lib/gitea

[repository]
ROOT = /var/lib/gitea/data/repositories

[server]
DOMAIN = localhost
SSH_DOMAIN = localhost
ROOT_URL = http://localhost:3000/
DISABLE_SSH = true
LFS_START_SERVER = true

[database]
DB_TYPE = sqlite3
PATH = /var/lib/gitea/data/gitea.db

[security]
INSTALL_LOCK = true
SECRET_KEY = Cpz0mFp9E1QF9SlbrUpDz9JyeU7gyDQThJFEpoqyVx4EFTOmzhPPnTLjNLxYJKKu
```

关键配置项：

- `WORK_PATH`：Gitea 工作根目录，custom / data / log 都在其中；
- `[repository] ROOT`：裸仓库的存放位置；
- `DOMAIN` / `ROOT_URL`：对外访问地址，网页展示的克隆链接由它派生，局域网部署写成 `http://<服务器IP>:3000/`；
- `DISABLE_SSH = true`：本文只用 HTTP 协议推拉，要开 SSH 见常见问题；
- `LFS_START_SERVER = true`：打开内置 LFS 服务，实体对象落在 `data/lfs`；
- `[database]`：SQLite3 单文件起步，无需额外数据库服务，后续可平滑换 MySQL / PostgreSQL；
- `INSTALL_LOCK = true`：跳过网页安装向导，直接以配置启动；
- `SECRET_KEY`：会话加密密钥，用下面命令生成后填入。

```bash
gitea generate secret SECRET_KEY
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:18:18.480</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">gitea generate secret SECRET_KEY</span>
<span style="color:#69FF94">Cpz0mFp9E1QF9SlbrUpDz9JyeU7gyDQThJFEpoqyVx4EFTOmzhPPnTLjNLxYJKKu</span></pre>

配置写完把属主交给 git（首次启动还要自动写密钥，保持可写）：

```bash
sudo chown gitea:gitea /etc/gitea/app.ini
```

{{< admonition warning "监听与暴露" >}}
Gitea 默认监听 `0.0.0.0:3000`，全网卡可达。公网服务器上建议用防火墙/安全组限制 3000 端口的来源，或把 `[server] HTTP_ADDR` 改绑 `127.0.0.1` 后套一层提供 HTTPS 的反向代理；纯内网使用保持默认即可。
{{< /admonition >}}

### 初始化与密钥

先跑一次 migrate：建库、校验配置，并把缺失的密钥自动写回 app.ini：

```bash
sudo -u gitea gitea migrate --config /etc/gitea/app.ini
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:18:24.451</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">runuser -u gitea -- gitea migrate --config /etc/gitea/app.ini</span>
<span style="color:#F8F8F2">2026/12/14 08:18:24 cmd/migrate.go:31:runMigrate() [I] AppPath: /usr/local/bin/gitea</span>
<span style="color:#F8F8F2">2026/12/14 08:18:24 cmd/migrate.go:32:runMigrate() [I] AppWorkPath: /var/lib/gitea</span>
<span style="color:#F8F8F2">2026/12/14 08:18:24 cmd/migrate.go:33:runMigrate() [I] Custom path: /var/lib/gitea/custom</span>
<span style="color:#F8F8F2">2026/12/14 08:18:24 cmd/migrate.go:34:runMigrate() [I] Log path: /var/lib/gitea/log</span>
<span style="color:#F8F8F2">2026/12/14 08:18:24 cmd/migrate.go:35:runMigrate() [I] Configuration file: /etc/gitea/app.ini</span>
<span style="color:#F8F8F2">2026/12/14 08:18:24 .../command_run.go:95:(*Command).Run() [I] PING DATABASE </span><span style="color:#69FF94">sqlite3</span></pre>

再看配置文件，三个密钥已被自动补齐——其中 LFS 服务自己的 JWT 密钥落在 `[server]` 段，不需要手工生成：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:18:25.100</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">grep -E &quot;^\[|JWT|TOKEN&quot; /etc/gitea/app.ini</span>
<span style="color:#F8F8F2">[repository]</span>
<span style="color:#F8F8F2">[server]</span>
<span style="color:#F8F8F2">LFS_JWT_SECRET = </span><span style="color:#69FF94">I1ex3O5oOU5PBes8J1g99nNbz8snJ3Cpb4nqicXoaZ0</span>
<span style="color:#F8F8F2">[database]</span>
<span style="color:#F8F8F2">[security]</span>
<span style="color:#F8F8F2">INTERNAL_TOKEN = eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJuYmYiOjE3OTcyMzYzMDR9.waTHyFylvuJ5Qw5sUHJ9llnMAVGvcBm5oEGnFSkBv3Y</span>
<span style="color:#F8F8F2">[oauth2]</span>
<span style="color:#F8F8F2">JWT_SECRET = tGcr2J-1n_UV-vs82gSlyUlo-MXh8pKQxQStgN9uIhk</span></pre>

### 创建管理员

```bash
sudo -u gitea gitea admin user create --config /etc/gitea/app.ini --admin \
  --username coder --password 'Gitea@2026' --email coder@example.com \
  --must-change-password=false
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:18:34.514</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">runuser -u gitea -- gitea admin user create --config /etc/gitea/app.ini --admin --username coder --password &apos;Gitea@2026&apos; --email coder@example.com</span>
<span style="color:#69FF94">New user &apos;coder&apos; has been successfully created!</span></pre>

`--must-change-password` 默认为 `true`，不加的话这个用户首次网页登录会被强制走改密流程；`gitea` 子命令也不能以 root 运行，所以统一 `sudo -u gitea` 执行。

### 前台试跑

```bash
sudo -u gitea gitea web --config /etc/gitea/app.ini
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:18:47.000</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">runuser -u gitea -- gitea web --config /etc/gitea/app.ini</span>
<span style="color:#F8F8F2">2026/12/14 08:18:46 cmd/web.go:273:runWeb() [I] Starting Gitea on PID: 2345</span>
<span style="color:#F8F8F2">2026/12/14 08:18:46 cmd/web.go:118:showWebStartupMessage() [I] Gitea version: </span><span style="color:#69FF94">28.4.0</span><span style="color:#F8F8F2"> built with go1.27.4</span>
<span style="color:#F8F8F2">2026/12/14 08:18:46 cmd/web.go:122:showWebStartupMessage() [I] * ConfigFile: /etc/gitea/app.ini</span>
<span style="color:#F8F8F2">2026/12/14 08:18:47 modules/storage/storage.go:251:initLFS() [I] Initialising LFS storage with type: local</span>
<span style="color:#F8F8F2">2026/12/14 08:18:47 modules/storage/local.go:49:NewLocalStorage() [I] Creating new Local Storage at </span><span style="color:#69FF94">/var/lib/gitea/data/lfs</span>
<span style="color:#5C6370">……（attachments、avatars 等其余存储与数据库初始化日志略）……</span>
<span style="color:#F8F8F2">2026/12/14 08:18:47 cmd/web.go:339:listen() [I] Listen: </span><span style="color:#69FF94">http://0.0.0.0:3000</span>
<span style="color:#F8F8F2">2026/12/14 08:18:47 cmd/web.go:346:listen() [I] </span><span style="color:#69FF94">LFS server enabled</span>
<span style="color:#F8F8F2">2026/12/14 08:18:47 modules/graceful/server.go:53:NewServer() [I] Starting new Web server: tcp:0.0.0.0:3000 on PID: 2345</span></pre>

`LFS server enabled` 说明 LFS 服务已随配置打开，`Creating new Local Storage at /var/lib/gitea/data/lfs` 是实体文件的落盘位置。`Ctrl+C` 停掉前台试跑，交给 systemd 常驻。

### 开机自启

服务单元取自官方仓库 `contrib/service/systemd/gitea.service`（v28.4.0），路径与本文完全一致，可直接使用：

```ini {title="/etc/systemd/system/gitea.service"}
[Unit]
Description=Gitea (Git with a cup of tea)
After=network.target

[Service]
Type=simple
User=gitea
Group=gitea
WorkingDirectory=/var/lib/gitea/
ExecStart=/usr/local/bin/gitea web --config /etc/gitea/app.ini
Restart=always
RestartSec=2s
Environment=USER=gitea HOME=/home/gitea GITEA_WORK_DIR=/var/lib/gitea

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now gitea
```

常用命令：

```bash
systemctl status gitea         # 查看运行状态
journalctl -u gitea -f         # 实时日志
sudo systemctl restart gitea   # 改完配置后重启
```

### MCP 服务

gitea-mcp 装好后，服务端以 HTTP 模式常驻一个共享实例，客户端凭访问令牌接入。

#### 生成访问令牌

MCP 客户端以 Gitea 访问令牌操作仓库，CLI 一条命令生成（网页「个人设置 → 应用」等效）：

```bash
sudo -u gitea gitea admin user generate-access-token --config /etc/gitea/app.ini \
  --username coder --token-name mcp --scopes all
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:19:38.000</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">gitea admin user generate-access-token --config /etc/gitea/app.ini --username coder --token-name mcp --scopes all</span>
<span style="color:#F8F8F2">Access token was successfully created: </span><span style="color:#69FF94">a5627de2d69f5adaf9d3dd096eae068103bf9f12</span></pre>

`--scopes all` 是全量授权；要收紧就换成 `write:repository,write:issue` 这类组合。令牌即身份，泄露后到网页「个人设置 → 应用」删除即可吊销。

#### HTTP 模式常驻

服务端以 HTTP 模式跑一个共享实例。Gitea 令牌由客户端随请求携带（直通模式），服务端本身不存任何令牌：

```ini {title="/etc/systemd/system/gitea-mcp.service"}
[Unit]
Description=Gitea MCP Server
After=network.target gitea.service

[Service]
Type=simple
User=gitea
ExecStart=/usr/local/bin/gitea-mcp -t http -H http://127.0.0.1:3000 -b 0.0.0.0 -p 8300
Restart=always
RestartSec=2s

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now gitea-mcp
```

关键参数：

- `-H http://127.0.0.1:3000`：上游 Gitea 地址，MCP Server 与 Gitea 同机时走本机回环；
- `-b 0.0.0.0 -p 8300`：MCP 服务自己的监听，全网卡 8300 端口，公网部署请用防火墙限制来源，或改绑 `127.0.0.1` 套一层反向代理；
- `-r` 只开放只读工具，`-S issue,pull_request` 按域裁剪工具面，把暴露面降到最小。

#### 客户端接入

MCP 客户端（Trae、Claude Desktop、Cursor 等）两种接法，任选其一。

连服务器的常驻实例（HTTP 端点）：

```json
{
  "mcpServers": {
    "gitea": {
      "url": "http://<服务器IP>:8300/mcp",
      "headers": {
        "Authorization": "Bearer <访问令牌>"
      }
    }
  }
}
```

或在客户端本地拉起（stdio，要求 AI 工具所在机器装有 gitea-mcp）：

```json
{
  "mcpServers": {
    "gitea": {
      "command": "gitea-mcp",
      "args": ["-t", "stdio", "-H", "http://<服务器IP>:3000"],
      "env": {
        "GITEA_ACCESS_TOKEN": "<访问令牌>"
      }
    }
  }
}
```

配置好后在工作台里试一句 "list all my repositories"，能列出仓库即接入成功。

## 验证

### HTTP 接口

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:18:52.100</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -o /dev/null -w &apos;%{http_code}\n&apos; http://127.0.0.1:3000/api/healthz</span>
<span style="color:#69FF94">200</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s http://127.0.0.1:3000/api/v1/version</span>
<span style="color:#F8F8F2">{&quot;version&quot;:</span><span style="color:#69FF94">&quot;28.4.0&quot;</span><span style="color:#F8F8F2">}</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -o /dev/null -w &apos;%{http_code}\n&apos; http://127.0.0.1:3000/</span>
<span style="color:#69FF94">200</span></pre>

- `/api/healthz` 返回 200：服务存活；
- `/api/v1/version` 返回实例版本号；
- 首页返回 200：`INSTALL_LOCK` 生效，没有安装向导拦截，直接进 Web。

### LFS 推拉实测

先交代原理，后面的输出才好对照：

- 仓库里存的是指针文件——三行文本（`version` / `oid` / `size`），实体二进制按内容哈希存到服务端 `data/lfs`；
- 客户端 push / pull 时，git-lfs 通过仓库的 HTTP 地址自动推导 LFS endpoint（`<repo>.git/info/lfs`），无需手工配置；
- 服务端在 app.ini 里已由 `LFS_START_SERVER = true` 打开，密钥已自动写入。

客户端机器同样需要 git-lfs：Ubuntu 上 `sudo apt install git-lfs`（24.04 仓库实测版本 3.4.1），Windows / macOS 从官网下载安装。

#### 建仓与推送

用 API 建一个演示仓库（网页上点「创建仓库」等效）：

```bash
curl -s -u coder:'Gitea@2026' -X POST http://127.0.0.1:3000/api/v1/user/repos \
  -H 'Content-Type: application/json' \
  -d '{"name":"lfs-demo","auto_init":true}' \
  | grep -oE '"(full_name|clone_url)":"[^"]+"'
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:18:55.000</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -u coder:&apos;Gitea@2026&apos; -X POST http://127.0.0.1:3000/api/v1/user/repos -H &apos;Content-Type: application/json&apos; -d &apos;{&quot;name&quot;:&quot;lfs-demo&quot;,&quot;auto_init&quot;:true}&apos; | grep -oE &quot;\&quot;(full_name|clone_url)\&quot;:\&quot;[^\&quot;]+\&quot;&quot;</span>
<span style="color:#F8F8F2">&quot;full_name&quot;:</span><span style="color:#69FF94">&quot;coder/lfs-demo&quot;</span>
<span style="color:#F8F8F2">&quot;clone_url&quot;:</span><span style="color:#69FF94">&quot;http://127.0.0.1:3000/coder/lfs-demo.git&quot;</span></pre>

克隆、声明 LFS 跟踪规则、提交一个 5 MiB 随机文件并推送（密码里的 `@` 在 URL 中要写成 `%40`，否则主机名解析会出错）：

```bash
git clone http://coder:Gitea%402026@127.0.0.1:3000/coder/lfs-demo.git
cd lfs-demo
git lfs install
git lfs track "*.zip"
head -c 5242880 /dev/urandom > dataset.zip
git add .gitattributes dataset.zip
git commit -m "add 5 MiB dataset via LFS"
git push origin main
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:19:05.200</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">git clone http://coder:Gitea%402026@127.0.0.1:3000/coder/lfs-demo.git</span>
<span style="color:#F8F8F2">Cloning into &apos;lfs-demo&apos;...</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">git lfs install</span>
<span style="color:#F8F8F2">Updated Git hooks.</span>
<span style="color:#F8F8F2">Git LFS initialized.</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">git lfs track &quot;*.zip&quot;</span>
<span style="color:#F8F8F2">Tracking &quot;*.zip&quot;</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">head -c 5242880 /dev/urandom &gt; dataset.zip</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">git add .gitattributes dataset.zip &amp;&amp; git commit -m &quot;add 5 MiB dataset via LFS&quot;</span>
<span style="color:#F8F8F2">[main 80cba66] add 5 MiB dataset via LFS</span>
<span style="color:#F8F8F2"> 2 files changed, 4 insertions(+)</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">git push origin main</span>
<span style="color:#69FF94">Uploading LFS objects: 100% (1/1), 5.2 MB | 0 B/s, done.</span>
<span style="color:#F8F8F2">To http://127.0.0.1:3000/coder/lfs-demo.git</span>
<span style="color:#F8F8F2">   167278e..80cba66  main -&gt; main</span></pre>

三个动作各司其职：`git lfs install` 初始化钩子（每台客户端机一次）；`git lfs track "*.zip"` 把模式写进 `.gitattributes`，之后该类型文件自动走 LFS；push 时 `Uploading LFS objects` 上传实体，Git 对象库里只留 132 字节的指针。

{{< admonition tip "凭证安全" >}}
演示为了省事把密码直接写进了克隆 URL——它会明文留在 `.git/config` 与 shell 历史里。生产环境建议用访问令牌替代密码（网页「个人设置 → 应用 → 生成新令牌」），或给 git 配置凭据管理器。
{{< /admonition >}}

#### 服务端存储核对

LFS 对象按内容哈希落盘，路径把 64 位哈希切成 `2 + 2 + 36` 三级目录，文件名就是 oid。两端哈希一致即存储无损：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:19:17.498</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">sha256sum dataset.zip</span>
<span style="color:#69FF94">5f300bcb5fc61f7bc3cd849d19b44a3c1faf693fcd38db1949d1ae078eeee68c</span><span style="color:#F8F8F2">  dataset.zip</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">find /var/lib/gitea/data/lfs -type f -exec ls -lh {} \;</span>
<span style="color:#F8F8F2">-rw-r--r-- 1 gitea gitea 5.0M Dec 14 08:19 </span><span style="color:#69FF94">/var/lib/gitea/data/lfs/5f/30/0bcb</span><span style="color:#F8F8F2">5fc61f7bc3cd849d19b44a3c1faf693fcd38db1949d1ae078eeee68c</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">find /var/lib/gitea/data/lfs -type f -exec sha256sum {} \;</span>
<span style="color:#69FF94">5f300bcb5fc61f7bc3cd849d19b44a3c1faf693fcd38db1949d1ae078eeee68c</span><span style="color:#F8F8F2">  /var/lib/gitea/data/lfs/5f/30/0bcb</span><span style="color:#F8F8F2">5fc61f7bc3cd849d19b44a3c1faf693fcd38db1949d1ae078eeee68c</span></pre>

#### 全新克隆拉取

换个目录做一次全新克隆，验证拉取侧：checkout 时 git-lfs 自动拉取实体（smudge），`git lfs ls-files` 的 `*` 表示实体文件已在工作区：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:19:22.000</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">git clone http://coder:Gitea%402026@127.0.0.1:3000/coder/lfs-demo.git /tmp/lfs-verify</span>
<span style="color:#F8F8F2">Cloning into &apos;/tmp/lfs-verify&apos;...</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">git lfs ls-files</span>
<span style="color:#69FF94">5f300bcb5f * dataset.zip</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">ls -lh dataset.zip</span>
<span style="color:#F8F8F2">-rw-r--r-- 1 root root 5.0M Dec 14 08:19 dataset.zip</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">git show HEAD:dataset.zip | head -4</span>
<span style="color:#F8F8F2">version https://git-lfs.github.com/spec/v1</span>
<span style="color:#F8F8F2">oid sha256:</span><span style="color:#69FF94">5f300bcb5fc61f7bc3cd849d19b44a3c1faf693fcd38db1949d1ae078eeee68c</span>
<span style="color:#F8F8F2">size 5242880</span></pre>

`git show HEAD:dataset.zip` 拿到的就是仓库里存的那三行指针——实体不占 Git 对象库，这是 LFS 的核心价值。

### MCP 协议验证

MCP 服务常驻后验一层协议：`/healthz` 看进程，`tools/list` 数工具，`tools/call` 真调一个 `get_me` 验证令牌直通与身份。

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:20:19.005</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -o /dev/null -w &apos;%{http_code}\n&apos; http://127.0.0.1:8300/healthz</span>
<span style="color:#69FF94">200</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -X POST http://127.0.0.1:8300/mcp -H &apos;Content-Type: application/json&apos; -H &apos;Accept: application/json, text/event-stream&apos; -H &apos;Authorization: Bearer a5627de2d69f5adaf9d3dd096eae068103bf9f12&apos; -d &apos;{&quot;jsonrpc&quot;:&quot;2.0&quot;,&quot;id&quot;:2,&quot;method&quot;:&quot;tools/list&quot;}&apos; | grep -oE &apos;&quot;name&quot;:&quot;[a-z_]+&quot;&apos; | wc -l</span>
<span style="color:#69FF94">48</span></pre>

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 16:20:31.000</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">f0ca9f69fc3f</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -X POST http://127.0.0.1:8300/mcp -H &apos;Content-Type: application/json&apos; -H &apos;Accept: application/json, text/event-stream&apos; -H &apos;Authorization: Bearer a5627de2d69f5adaf9d3dd096eae068103bf9f12&apos; -d &apos;{&quot;jsonrpc&quot;:&quot;2.0&quot;,&quot;id&quot;:3,&quot;method&quot;:&quot;tools/call&quot;,&quot;params&quot;:{&quot;name&quot;:&quot;get_me&quot;,&quot;arguments&quot;:{}}}&apos;</span>
<span style="color:#F8F8F2">event: message</span>
<span style="color:#F8F8F2">data: {&quot;jsonrpc&quot;:&quot;2.0&quot;,&quot;id&quot;:3,&quot;result&quot;:{&quot;content&quot;:[{&quot;type&quot;:&quot;text&quot;,&quot;text&quot;:&quot;{\&quot;avatar_url\&quot;:\&quot;http://127.0.0.1:3000/avatars/ba0ef6ed0fc5cd48cc2f7b096f1a39b9dc42794b6bdcf1f0380f870e268eef34\&quot;,\&quot;email\&quot;:\&quot;coder@example.com\&quot;,\&quot;full_name\&quot;:\&quot;\&quot;,\&quot;html_url\&quot;:\&quot;http://127.0.0.1:3000/coder\&quot;,\&quot;id\&quot;:1,\&quot;is_admin\&quot;:true,</span><span style="color:#69FF94">\&quot;login\&quot;:\&quot;coder\&quot;</span><span style="color:#F8F8F2">}&quot;}]}}</span></pre>

`get_me` 返回的正是令牌属主 coder 的身份——MCP 客户端拿到的每个工具背后都是这一次 HTTP 调用，权限边界就是令牌的 scopes。

### 浏览器访问

局域网部署直接访问 `http://<服务器IP>:3000`。登录后打开仓库，文件列表里 LFS 跟踪的文件带专属图标，仓库统计也会单独标出 `lfs: 5.0 MiB` 的占用：

{{< image src="/images/gitea/repo-lfs.jpg" alt="Gitea 仓库文件列表，dataset.zip 带 LFS 图标" caption="登录后的 Gitea 仓库页，dataset.zip 走 LFS 存储（Docker 实测截图）" >}}

以上安装、首启配置、建仓与 LFS 推拉、MCP 服务验证命令均在 Docker 的 Ubuntu 24.04 容器里实测；Gitea 的 systemd 服务单元内容取自官方仓库 v28.4.0 的 `contrib/service/systemd/gitea.service`。

## 常见问题

- **忘记管理员密码**：`sudo -u gitea gitea admin user change-password --config /etc/gitea/app.ini --username coder --password '新密码'`；
- **首次网页登录被要求强制改密**：CLI 建的用户默认 `--must-change-password=true`，建用户时显式传 `false` 可跳过；
- **端口被占用**：`ss -ltnp | grep 3000` 找到占用进程，或修改 `[server] HTTP_PORT` 并同步更新 `ROOT_URL`；
- **要支持 SSH 协议克隆**：把 `DISABLE_SSH` 改为 `false`，Gitea 会自动管理 gitea 用户的 `authorized_keys`，克隆地址形如 `gitea@<服务器>:coder/lfs-demo.git`；
- **升级**：下载新版二进制替换 `/usr/local/bin/gitea` 后 `sudo systemctl restart gitea`，配置、仓库、SQLite 与 LFS 对象都在 `/etc/gitea` 与 `/var/lib/gitea`，启动时 Gitea 会自动完成数据库迁移；
- **LFS 存储挪到对象存储**：`[server]` 里 `LFS_STORAGE_TYPE = minio` 并补 `LFS_MINIO_*` 系列配置项，可把大文件挪出本地磁盘，配置项见官方配置手册。
