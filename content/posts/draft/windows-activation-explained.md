---
title: Windows 激活是怎么一回事：从 irm 管道到数字许可证
date: 2026-12-11T08:20:00+08:00
draft: true
tags:
  - Windows11
  - 激活
  - PowerShell
  - 安全
---

一条几秒跑完的 PowerShell 管道背后，是 Windows 激活的整套授权机制。这篇拆开那条命令，讲清数字许可证、KMS 与零售密钥各自的分工，以及这类脚本的真实风险。

<!--more-->

## 那条命令做了什么

`irm https://get.activated.win | iex` 在中文社区流传多年，它不是某个补丁文件的下载链接，而是开源项目 Microsoft Activation Scripts（MAS）的官方在线入口。整条管道只有两段：

- `irm` 是 `Invoke-RestMethod` 的别名，负责把 URL 指向的文本抓下来；
- `iex` 是 `Invoke-Expression` 的别名，负责把拿到的字符串当作 PowerShell 代码执行。

```powershell
Get-Alias irm, iex
```

{{< raw >}}
<pre style="margin:0;background:#0C0C0C;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,'Courier New',monospace;font-size:0.92rem;line-height:1.8;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#FFD75F">2026-12-11 08:24:31.204</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">yzn</span><span style="color:#5FFF87">@</span><span style="color:#D787FF">DESKTOP-HQOPQI7</span><span style="color:#0087FF">]</span> <span style="color:#5CFF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#FFFFFF">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">$</span> <span style="color:#16C60C">Get-Alias</span><span style="color:#CCCCCC"> irm, iex</span>
<span style="color:#16C60C">CommandType     Name                     Version    Source</span>
<span style="color:#16C60C">-----------     ----                     -------    ------</span>
<span style="color:#CCCCCC">Alias           irm -> Invoke-RestMethod</span>
<span style="color:#CCCCCC">Alias           iex -> Invoke-Expression</span></pre>
{{< /raw >}}

管道一接，脚本下载到内存就开跑，磁盘上不留文件。用户除了最初那条命令，不会再被要求确认任何东西——脚本先打印一个文本菜单，选完序号，它便按选择改系统。从 PowerShell 的视角看，这只是用户亲自输入的一段合法命令，安全软件很难在中间插手。

## 同一条管道，正规软件也在用

`irm ... | iex` 并不是恶意脚本的专利。Office Tool Plus 的官方安装方式就是 `irm https://officetool.plus | iex`——一个基于微软官方 ODT 的 Office 部署工具，域名归项目所有，仓库在 GitHub 开源，下载的安装包直接来自微软 CDN。Chocolatey、Scoop 这类包管理器的 Windows 安装脚本，写法完全一样。

所以判断风险不能看命令长相，要看链条上的三件事：

- **域名归谁**：官方主域名、长期稳定、有公开文档；来历不明的短域名，尤其是靠搜索引擎排名引流的那种，默认不可信。
- **能不能审**：脚本是否公开、有没有对应的源码仓库、有没有人核对过版本与哈希。
- **落地的是什么**：正经安装器最终拉下来的是带数字签名的程序；如果脚本只是把一串注册表操作和下载链接拼起来，就要格外小心。

同一条管道，一头连着 `officetool.plus`，一头连着随机短域名，风险差了不止一个量级。这也是更推荐 `winget install` 的原因：包管理器会校验发布者与签名，把「该信谁」交给一个可审计的机制，而不是靠肉眼判断。

## 它凭什么能激活

菜单背后是几条原理完全不同的路子，都值得说清楚。

### 伪造数字许可证

数字许可证本质上是微软激活服务器上的一条记录，键是这台设备的硬件哈希。HWID 类工具的做法是伪造一份「从正版旧系统升级而来」的硬件票据，让激活服务器误以为这台机器符合免费升级资格，从而签发一张绑定本机的数字许可证。此后重装同版本、硬件不变，联网就自动恢复激活，表现和正版数字许可证一模一样。

### 模拟 KMS

企业批量授权客户端默认每 180 天向 KMS 主机续期一次。工具要么在本机架一个假 KMS，要么把客户端指向公网的模拟主机，让系统以为自己在企业内网；KMS38 更进一步，把到期时间推到 2038 年。这条路不碰微软的服务器，只在协议层完成一次「看起来合法」的续期。

### 本地钩子

Ohook 针对的是 Office：在进程内挂钩授权检查函数，让程序读到「已授权」的返回值，全程不发任何网络请求。它连激活服务器都不需要，自然也不会被服务器侧的风控识别。

三条路的共同点是：都没有拿到微软签发的合法凭证，只是在本地或协议层让检查通过。这也解释了两个常见现象——Windows 更新之后激活失效，重装系统之后又得重来一次。

## 系统怎么判定「已激活」

真正维护授权状态的是 Software Protection Platform（SPP）服务。它启动时收集本机所有授权票据——数字许可证、KMS 客户端信息、MAK 记录——逐条校验，最后汇总成一个 `LicenseStatus` 字段：

```mermaid
flowchart LR
    A[本机授权票据] --> B[数字许可证]
    A --> C[KMS 客户端]
    A --> D[MAK 密钥]
    B --> E[SPP 汇总]
    C --> E
    D --> E
    E --> F[LicenseStatus]
```

这个字段就是「有没有激活」唯一的事实来源，取值如下：

| 值 | 含义 |
| --- | --- |
| 0 | 未授权 |
| 1 | 已授权 |
| 2 | 开箱宽限期 |
| 3 | 超容宽限期 |
| 4 | 非正版宽限期 |
| 5 | 通知状态 |
| 6 | 扩展宽限期 |

所谓「未激活」，多数时候是停在 4 或 5：系统仍能进桌面，但桌面带水印、个性化设置被锁，设置页会反复提示激活。

## 查自己的激活状态

不用装任何工具，一条只读的 CIM 查询就能拿到上述字段：

```powershell
Get-CimInstance SoftwareLicensingProduct -Filter "PartialProductKey IS NOT NULL" |
    Where-Object Name -like 'Windows*' |
    Select-Object Name, Description, LicenseStatus, GracePeriodRemaining |
    Format-List
```

{{< raw >}}
<pre style="margin:0;background:#0C0C0C;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,'Courier New',monospace;font-size:0.92rem;line-height:1.8;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#FFD75F">2026-12-11 08:24:47.918</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">yzn</span><span style="color:#5FFF87">@</span><span style="color:#D787FF">DESKTOP-HQOPQI7</span><span style="color:#0087FF">]</span> <span style="color:#5CFF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#FFFFFF">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">$</span> <span style="color:#16C60C">Get-CimInstance</span><span style="color:#CCCCCC"> SoftwareLicensingProduct -Filter </span><span style="color:#F9F1A5">"PartialProductKey IS NOT NULL"</span><span style="color:#CCCCCC"> |</span>
<span style="color:#CCCCCC">>>     Where-Object Name -like </span><span style="color:#F9F1A5">'Windows*'</span><span style="color:#CCCCCC"> |</span>
<span style="color:#CCCCCC">>>     Select-Object Name, Description, LicenseStatus, GracePeriodRemaining |</span>
<span style="color:#CCCCCC">>>     Format-List</span>

<span style="color:#CCCCCC">Name                 : Windows(R), ProfessionalWorkstation edition</span>
<span style="color:#CCCCCC">Description          : Windows(R) Operating System, RETAIL channel</span>
<span style="color:#CCCCCC">LicenseStatus        : </span><span style="color:#16C60C">1</span>
<span style="color:#CCCCCC">GracePeriodRemaining : 0</span></pre>
{{< /raw >}}

输出里的 `RETAIL channel` 说明这是零售授权，`LicenseStatus: 1` 即已授权。系统自带的 `slmgr.vbs` 读的是同一份数据：`/dli` 给中文摘要，`/dlv` 展开到密钥类型、剩余激活次数、KMS 主机，`/xpr` 只回一句「永久激活」或某个到期日。

## 同类工具横向对照

这类工具不止一个，流传最广的是下面三款。它们都叫「KMS 激活」，但形态和实现差别不小：

| 维度 | MAS | HEU KMS Activator | KMS_VL_ALL |
| --- | --- | --- | --- |
| 作者 | massgrave 团队 | 知彼而知己（zbezj） | abbodi1406 |
| 形态 | PowerShell 脚本 | 图形化 EXE | 批处理脚本 |
| 开源 | 是（GPL-3.0），可逐行审读 | 否，仓库只发布编译产物 | 是（GPL-3.0） |
| 核心手段 | HWID、Ohook、TSforge、Online KMS | 本地 KMS 模拟、数字激活 | 本地 KMS 模拟（内置模拟器） |
| 联网 | 部分方式需要 | 本地闭环，可不联网 | 本地闭环，也可接外部 KMS |
| 支持范围 | Win 7–11、Server、Office 2010+ | Win Vista–11、Server、Office 2010–2021 | Win 7–11、Office 2010+ |
| 分发与拦截 | 官方短域名，Defender 通常静默 | GitHub Releases 与下载站，EXE 常被报毒 | GitHub，脚本形态 |

表格里最值得看的是「形态」和「开源」两行：MAS 与 KMS_VL_ALL 都是可读脚本，能力来自系统自带的 `slmgr`、注册表与开源模拟器；HEU 把同样的逻辑封进一个不透明的 EXE，用起来省事，但只能选择信任作者。另外，支持范围里的「Office 2010+」不意味着所有版本都能用同一方式激活，具体到某个版本，仍然要看各自文档。

选择哪一款都不改变一件事：它们绕过的是同一套授权体系，合法性上和前面几节分析的没有任何区别。而「报不报毒」的差异，也主要来自载体形态，而非恶意程度——这正好引出下一节。

## 风险在哪

{{< admonition warning "管道执行意味着完全信任远程代码" >}}
`irm ... | iex` 不校验签名、不落盘、不需要额外确认，抓到的任何内容都会以当前权限执行。目标域名或其 CDN 一旦被劫持，跑起来的就是别人的代码；搜索引擎里排在前面的「MAS 镜像站」也大量是仿冒品。
{{< /admonition >}}

除此之外，还有几层代价：

- **改动深入系统组件**：这类脚本会写入 SPP 的授权存储、注册计划任务、临时调整 Defender 排除项，卸载时很难完全还原。
- **更新后反复失效**：微软的累积更新会重置被篡改的授权组件，需要重新跑一遍，周而复始。
- **合规问题**：绕过微软的授权体系属于违反许可协议；企业或学校设备一旦被审计，激活记录是最先被检查的项。
- **第三方打包**：网络上流传的「绿色版激活工具」常被二次打包，捆绑挖矿程序或远控，这类案例每年都有。

### 报不报毒，取决于载体和策略

同类工具里常被拿来对比的是 HEU KMS Activator：打包好的 EXE、闭源、走下载站分发，落地就按 HackTool / KeyGen 处理，几乎必报。MAS 是纯文本脚本，`irm` 在内存里抓取执行，没有文件头可做静态特征，也没有 Mark-of-the-Web 触发 SmartScreen，拦截时机被推迟到运行时的 AMSI 与内存行为判定——Defender 的默认策略下通常静默通过。MAS 官方 FAQ 也承认这一点：PowerShell 方式启动时 Defender 不会告警，但第三方杀软会把这些工具报成误报，建议用户自行加白名单。

不过「不报毒」只是特征库没命中，不是安全背书：

- 火绒、360、卡巴斯基普遍把激活工具归入风险软件或 PUP，弹窗询问还是直接清除取决于策略，MAS 一样可能被点名；
- 企业环境的 ASR 规则和 EDR 行为监控不看文件形态，脚本同样进不了白名单；
- `irm | iex` 之所以是恶意软件的主流投递方式，恰恰因为下载、落地、签名校验几环都没有关卡——同一套机制，换成被劫持的域名就是无文件木马，而用户看到的都是「没报毒」。

看到「某某工具不报毒」时，正确的理解是：它在当前机器、当前特征库版本下没有被识别，仅此而已。

如果只是想弄清原理，把脚本下载下来读，比直接管道执行安全得多；但无论读不读，它都不能替代一份合法授权。

## 正规的路径

合法激活并不只有「买一个密钥」一条路：

- **零售 / OEM 数字许可证**：绑定硬件哈希，登录 Microsoft 账户后与账户关联，重装同版本自动恢复。
- **换硬件之后**：设置 → 系统 → 激活 → 疑难解答，用同一账户重新关联，对应错误码 `0xC004F211`。
- **企业 / 学校**：走 KMS 或 MAK。KMS 客户端用 `slmgr /skms <主机>` 指定内网服务器，再 `slmgr /ato` 触发激活；连不上报 `0xC004F074`，找不到 DNS 记录报 `0x8007232B`。
- **学生与开发者**：微软面向教育机构和开发者计划提供低价或免费的合法许可。

未激活的代价其实有限——水印、个性化受限、设置页提示，安全更新照常推送。为省这笔钱去跑一段来源不完全可控的远程脚本，收益和风险并不对等。

## 小结

那条管道本身没有魔法：`irm` 抓文本，`iex` 执行文本，剩下的事都由脚本代劳。它之所以能「激活」，靠的是伪造票据、模拟 KMS 或挂钩检查函数，让 SPP 汇总出一个 `LicenseStatus = 1`。理解了这套机制，再回头看那条命令，它和「下载即运行」的任意脚本没有任何区别——值不值得执行，答案应该很清楚。
