---
title: Ubuntu 24.04 安装配置 File Browser
date: 2026-12-14T20:44:00+08:00
draft: false
capitalize_titles: false
tags:
  - Ubuntu 24.04
  - File Browser
  - 个人网盘
  - 自托管
---

公有网盘限速、隐私不可控，Nextcloud 这类自托管方案又偏重，File Browser 用单个二进制就能把一台服务器变成个人轻量级网盘——指向一个目录即可在浏览器里上传、浏览、预览和分享文件。
本文以 `v2.63.23` 为例，完整介绍了在 Ubuntu 24.04 上安装、配置、systemd 常驻与 HTTP 接口验证的全流程。

<!--more-->

{{< admonition warning "项目现状：已归档" >}}
- 上游仓库已于 2026-09-01 归档，`v2.63.23` 是最后一个版本，之后不再有功能更新与安全修复；
- README 点名两类已知问题不会修复：命令执行 / 钩子（默认关闭，重新打开等同于交出 shell 权限）与会话 JWT（无法吊销，泄露的令牌到期前一直有效）；
- 官方给继续使用者的建议：不要直接暴露公网，前面套一层终止 TLS 并自带认证的反向代理，保持命令执行关闭，以非特权用户或容器运行且只挂载要暴露的目录。本文的配置按这几条来。
{{< /admonition >}}

## 安装

### 下载与安装

File Browser 官方在 GitHub Release 提供各平台的单文件二进制，tar 包里只有一个可执行文件，没有运行时依赖。按 CPU 架构选 `linux-amd64` / `linux-arm64`：

```bash
# 下载与校验分两步，升级时替换版本号即可
wget https://github.com/filebrowser/filebrowser/releases/download/v2.63.23/linux-amd64-filebrowser.tar.gz
wget https://github.com/filebrowser/filebrowser/releases/download/v2.63.23/filebrowser_2.63.23_checksums.txt
grep linux-amd64 filebrowser_2.63.23_checksums.txt > target.sha256
sha256sum -c target.sha256

tar -xzf linux-amd64-filebrowser.tar.gz filebrowser
sudo install -m 755 filebrowser /usr/local/bin/filebrowser
```

安装过程的关键输出：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 20:38:26.210</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">db5655516ced</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -fLO https://github.com/filebrowser/filebrowser/releases/download/v2.63.23/linux-amd64-filebrowser.tar.gz</span>
<span style="color:#5C6370">……（15 MB 下载进度略，实测直连 GitHub 约 40 KB/s）……</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -fsSLO https://github.com/filebrowser/filebrowser/releases/download/v2.63.23/filebrowser_2.63.23_checksums.txt</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">grep linux-amd64 filebrowser_2.63.23_checksums.txt &gt; target.sha256</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">sha256sum -c target.sha256</span>
<span style="color:#F8F8F2">linux-amd64-filebrowser.tar.gz: </span><span style="color:#69FF94">OK</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">tar -xzf linux-amd64-filebrowser.tar.gz filebrowser</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">install -m 755 filebrowser /usr/local/bin/filebrowser</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">filebrowser version</span>
<span style="color:#F8F8F2">File Browser </span><span style="color:#69FF94">v2.63.23/e8a388f8</span></pre>

装完后的格局比 Gitea 这类服务还要简单：程序本体就是 `/usr/local/bin/filebrowser` 一个文件，约 35 MB，Vue 前端编译产物全部内嵌在里面；设置与用户存在一个 SQLite 数据库里，对外的数据则是你指定的那个目录本身——没有数据库服务，也没有额外的运行时。

{{< admonition tip "国内加速" >}}
GitHub Release 下载慢时，可以加镜像前缀手动下载，再走同样的校验与安装步骤：

```bash
wget https://ghfast.top/https://github.com/filebrowser/filebrowser/releases/download/v2.63.23/linux-amd64-filebrowser.tar.gz
```
{{< /admonition >}}

## 配置

### 创建专用用户 filebrowser

File Browser 以哪个用户运行，浏览器里对文件的读写就是谁的权限。建一个专用系统用户来跑，而不是用 root：

```bash
sudo adduser --system --shell /bin/bash --gecos 'File Browser Service' --group --disabled-password --home /home/filebrowser filebrowser
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 20:39:52.916</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">db5655516ced</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">adduser --system --shell /bin/bash --gecos &apos;File Browser Service&apos; --group --disabled-password --home /home/filebrowser filebrowser</span>
<span style="color:#F8F8F2">info: Selecting UID from range 100 to 999 ...</span>
<span style="color:#F8F8F2">info: Selecting GID from range 100 to 999 ...</span>
<span style="color:#F8F8F2">info: Adding system user `filebrowser&apos; (</span><span style="color:#69FF94">UID 100</span><span style="color:#F8F8F2">) ...</span>
<span style="color:#F8F8F2">info: Adding new group `filebrowser&apos; (GID 101) ...</span>
<span style="color:#F8F8F2">info: Adding new user `filebrowser&apos; (UID 100) with group `filebrowser&apos; ...</span>
<span style="color:#F8F8F2">info: Creating home directory `/home/filebrowser&apos; ...</span></pre>

### 目录规划

两组目录：`/etc/filebrowser` 放数据库（设置与用户），`/srv/filebrowser` 是对外暴露的文件根目录：

```bash
sudo mkdir -p /etc/filebrowser /srv/filebrowser
sudo chown -R filebrowser:filebrowser /srv/filebrowser
```

`/etc/filebrowser` 先保持 root 属主，初始化完再把整个目录交给 `filebrowser`——SQLite 运行时要在同目录写日志文件，只给数据库文件写权限是不够的。

### 初始化配置与管理员

```bash
sudo filebrowser -d /etc/filebrowser/filebrowser.db config init
sudo filebrowser -d /etc/filebrowser/filebrowser.db config set --address 0.0.0.0 --port 8080 --root /srv/filebrowser --locale zh-cn
sudo filebrowser -d /etc/filebrowser/filebrowser.db users add admin 'FileBrowser@2026' --perm.admin
sudo chown -R filebrowser:filebrowser /etc/filebrowser
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 20:40:12.640</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">db5655516ced</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">filebrowser -d /etc/filebrowser/filebrowser.db config init</span>
<span style="color:#F8F8F2">2026/12/14 12:40:17 No config file used</span>
<span style="color:#F8F8F2">2026/12/14 12:40:17 Using database: /etc/filebrowser/filebrowser.db</span>

<span style="color:#F8F8F2">Congratulations! You&apos;ve set up your database to use with File Browser.</span>
<span style="color:#F8F8F2">Now add your first user via &apos;filebrowser users add&apos; and then you just</span>
<span style="color:#F8F8F2">need to call the main command to boot up the server.</span>
<span style="color:#5C6370">……（默认配置全量回显略，最小密码长度 12 位）……</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">filebrowser -d /etc/filebrowser/filebrowser.db config set --address 0.0.0.0 --port 8080 --root /srv/filebrowser --locale zh-cn</span>
<span style="color:#5C6370">……（配置全量回显略，关键项见下文列表）……</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">filebrowser -d /etc/filebrowser/filebrowser.db users add admin &apos;FileBrowser@2026&apos; --perm.admin</span>
<span style="color:#F8F8F2">2026/12/14 12:40:18 Using database: /etc/filebrowser/filebrowser.db</span>
<span style="color:#F8F8F2">ID  Username  Scope  Locale  V. Mode  S.Click  Red. After C/M  </span><span style="color:#69FF94">Admin</span><span style="color:#F8F8F2">  Execute  Create  Rename  Modify  Delete  Share  Download  Pwd Lock</span>
<span style="color:#F8F8F2">1   </span><span style="color:#69FF94">admin</span><span style="color:#F8F8F2">     /      zh-cn   list     false    false           </span><span style="color:#69FF94">true</span><span style="color:#F8F8F2">   true     true    true    true    true    true   true      false</span></pre>

关键配置项：

- `-d`：数据库路径，`config` / `users` 等所有子命令共用同一个库；
- `config init`：建库并写入默认设置，默认最小密码长度是 **12 位**，管理员密码不够长会直接报错；
- `--address`：监听地址，默认 `127.0.0.1`；本文写成 `0.0.0.0` 是为了局域网访问（见下面的安全提醒）；
- `--port`：监听端口，默认 `8080`；
- `--root`：对外暴露的根目录，浏览器里能看到的只有这个目录以下的文件；
- `--locale`：新建用户的默认界面语言，管理员建好后已继承为 `zh-cn`；
- `users add <用户名> <密码> --perm.admin`：命令行建管理员，网页端「设置 → 用户管理」等效；
- 最后一条 `chown` 把整个 `/etc/filebrowser` 交给运行用户，否则服务起得来但写库会报权限错误。

{{< admonition warning "监听与暴露" >}}
- `0.0.0.0` 只适合可信内网。公网场景应保持默认的 `127.0.0.1`，再套一层终止 TLS 且自带认证的反向代理——这也是归档公告里给继续使用者的建议；
- 命令执行 / 钩子功能默认关闭（配置里的 `Exec Enabled: false`），不要用 `--disable-exec=false` 重新打开，它能执行任意命令；
- 会话是自包含 JWT、无法吊销：改密码或退出登录都不会让已签发的令牌失效，默认有效期 2 小时，泄露按有效期处理，可用 `--tokenExpirationTime` 收紧。
{{< /admonition >}}

### 前台试跑

```bash
sudo -u filebrowser filebrowser -d /etc/filebrowser/filebrowser.db
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 20:40:31.000</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">db5655516ced</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">runuser -u filebrowser -- filebrowser -d /etc/filebrowser/filebrowser.db</span>
<span style="color:#F8F8F2">2026/12/14 12:40:34 No config file used</span>
<span style="color:#F8F8F2">2026/12/14 12:40:34 Using database: /etc/filebrowser/filebrowser.db</span>
<span style="color:#F8F8F2">2026/12/14 12:40:34 NOTICE: File Browser is being wound down.</span>
<span style="color:#5C6370">……（归档通知共四行，后三行略）……</span>
<span style="color:#F8F8F2">2026/12/14 12:40:34 Listening on </span><span style="color:#69FF94">[::]:8080</span></pre>

`Listening on [::]:8080` 出现即启动成功，双栈监听同时覆盖 IPv4 与 IPv6；`NOTICE` 那几行就是前面说的归档提醒，每次启动都会打印。`Ctrl+C` 停掉前台试跑，交给 systemd 常驻。

### 开机自启

官方仓库没有附带 systemd 单元文件，按上面的前台启动命令写一个最小单元即可：

```ini {title="/etc/systemd/system/filebrowser.service"}
[Unit]
Description=File Browser
After=network.target

[Service]
User=filebrowser
Group=filebrowser
WorkingDirectory=/home/filebrowser
ExecStart=/usr/local/bin/filebrowser -d /etc/filebrowser/filebrowser.db
Restart=always
RestartSec=2s

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now filebrowser
```

常用命令：

```bash
systemctl status filebrowser        # 查看运行状态
journalctl -u filebrowser -f        # 实时日志
sudo systemctl restart filebrowser  # 改完配置后重启
```

## 验证

### HTTP 接口与登录

File Browser 是前后端一体的单页应用，所有 `/api/` 路由都要求认证，登录用账号密码换 JWT，后续请求放在 `X-Auth` 头里：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 20:40:52.100</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">db5655516ced</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -o /dev/null -w &apos;%{http_code}\n&apos; http://127.0.0.1:8080/</span>
<span style="color:#69FF94">200</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -o /dev/null -w &apos;%{http_code}\n&apos; http://127.0.0.1:8080/api/resources/</span>
<span style="color:#69FF94">401</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">TOKEN=$(curl -s -X POST -H &apos;Content-Type: application/json&apos; -d &apos;{&quot;username&quot;:&quot;admin&quot;,&quot;password&quot;:&quot;FileBrowser@2026&quot;}&apos; http://127.0.0.1:8080/api/login)</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">echo $TOKEN</span>
<span style="color:#F8F8F2">eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyIjp7</span><span style="color:#5C6370">……（JWT 过长，截断）……</span></pre>

拿到令牌后把数据目录的增删改查和分享逐个过一遍：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-14 20:41:05.400</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">db5655516ced</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -H &quot;X-Auth: $TOKEN&quot; http://127.0.0.1:8080/api/resources/ | head -c 300</span>
<span style="color:#F8F8F2">{&quot;items&quot;:[{&quot;path&quot;:&quot;/图片&quot;,&quot;name&quot;:&quot;图片&quot;</span><span style="color:#5C6370">,……</span><span style="color:#F8F8F2">&quot;isDir&quot;</span><span style="color:#69FF94">:true</span><span style="color:#F8F8F2">},</span><span style="color:#5C6370">……</span><span style="color:#F8F8F2">,&quot;numDirs&quot;:</span><span style="color:#69FF94">2</span><span style="color:#F8F8F2">,&quot;numFiles&quot;:</span><span style="color:#69FF94">1</span><span style="color:#5C6370">,……</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">echo &apos;hello from filebrowser&apos; &gt; /tmp/hello.txt</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -X POST -T /tmp/hello.txt -H &quot;X-Auth: $TOKEN&quot; &quot;http://127.0.0.1:8080/api/resources/hello.txt?override=true&quot; -o /dev/null -w &apos;%{http_code}\n&apos;</span>
<span style="color:#69FF94">200</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -H &quot;X-Auth: $TOKEN&quot; http://127.0.0.1:8080/api/raw/hello.txt</span>
<span style="color:#F8F8F2">hello from filebrowser</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s -X POST -H &quot;X-Auth: $TOKEN&quot; -H &apos;Content-Type: application/json&apos; -d &apos;{&quot;expires&quot;:&quot;&quot;,&quot;unit&quot;:&quot;hours&quot;}&apos; http://127.0.0.1:8080/api/share/hello.txt</span>
<span style="color:#F8F8F2">{&quot;hash&quot;:</span><span style="color:#69FF94">&quot;Tr2vqgBm&quot;</span><span style="color:#F8F8F2">,&quot;path&quot;:&quot;/hello.txt&quot;,&quot;userID&quot;:1,&quot;expire&quot;:0,&quot;hasPassword&quot;:false}</span>
<span style="color:#D787FF">#</span> <span style="color:#F8F8F2">curl -s http://127.0.0.1:8080/api/public/share/Tr2vqgBm</span>
<span style="color:#F8F8F2">{&quot;path&quot;:&quot;&quot;,&quot;name&quot;:</span><span style="color:#69FF94">&quot;hello.txt&quot;</span><span style="color:#F8F8F2">,&quot;size&quot;:23,</span><span style="color:#5C6370">……</span><span style="color:#F8F8F2">&quot;type&quot;:&quot;text&quot;}</span></pre>

几个检查点：

- 首页返回 200：内嵌前端与静态资源正常，单页应用可直接打开；
- 不带令牌访问 `/api/resources/` 返回 401：API 默认全部要求认证；
- `POST /api/login` 用账号密码换到 JWT，后续请求带 `X-Auth` 头即可，错误密码返回 403；
- 上传返回 200、`/api/raw/<路径>` 原样取回内容，读写链路通；
- `POST /api/share/<路径>` 返回 8 位 hash，`/api/public/share/<hash>` 与 `/share/<hash>` 页面无需登录即可访问——这就是界面上的「分享」功能，删除分享即失效。

{{< admonition note "没有健康检查接口" >}}
File Browser 没有专门的健康检查路由，`/api/health` 会被当成前端路由回落到首页返回 200，用它判活会误报。判活看两个信号：`/` 返回 200 且 `/api/resources/` 返回 401，或直接 `ss -ltnp | grep 8080` 看端口监听。
{{< /admonition >}}

### 浏览器访问

局域网部署直接访问 `http://<服务器IP>:8080`，输入管理员账号密码后就能看到文件列表：

{{< image src="/images/filebrowser/filebrowser-ui.png" alt="登录后的 File Browser 文件列表" caption="登录后的 File Browser 文件列表，左侧是目录树与新建入口（Docker 实测截图）" >}}

左侧栏是目录树与新建文件夹 / 文件、设置、退出的入口，右侧是文件列表，支持上传、下载、重命名、在线预览文本与图片；每个文件还能生成前面验证过的分享链接。

以上安装、配置、前台试跑与 HTTP 接口验证命令均在 Docker 的 Ubuntu 24.04 容器里实测；systemd 单元按官方前台启动命令编写，容器内没有 systemd，未实际运行。

## 常见问题

- **忘记密码**：`sudo filebrowser -d /etc/filebrowser/filebrowser.db users update admin --password '新密码'`，改完重启服务；
- **建的密码被拒绝**：默认最小密码长度 12 位，可用 `config set --minimumPasswordLength` 调整；
- **端口被占用**：`ss -ltnp | grep 8080` 找到占用进程，或 `config set --port 9090` 换端口；
- **页面能开但文件读写报错**：检查 `--root` 目录的属主与运行用户是否一致，新建文件 / 目录默认权限是 `0o640` / `0o750`；
- **升级**：替换 `/usr/local/bin/filebrowser` 后重启服务，设置与用户都在数据库里，不受影响；不过根据归档公告，`v2.63.23` 之后已不会有新版本；
- **想加 HTTPS**：`config set --cert / --key` 指定证书，或者保持 `127.0.0.1` 监听、由反向代理终结 TLS（官方建议后者）。
