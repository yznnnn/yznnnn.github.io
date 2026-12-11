---
title: PowerShell 自定义终端提示符样式
date: 2026-12-09T09:50:00+08:00
draft: true
tags:
  - PowerShell
  - 终端
  - 美化
---

PowerShell 默认的提示符非常简陋，时间戳、用户名和当前目录等信息一概没有。
想要实现更好看的提示符样式，可以借助 oh-my-posh 等主题工具，但它们毕竟是第三方工具，会引入额外的依赖。
本文介绍如何通过 PowerShell 的原生机制，低成本实现自定义提示符样式，效果如下：
{{< raw >}}
<div style="background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,'Courier New',monospace;font-size:0.92rem;line-height:1.8;overflow-x:auto;">
  <div style="white-space:nowrap;"><span style="color:#0087FF">┌─[</span><span style="color:#FFD75F">2026-12-09 09:48:54.894</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">yzn</span><span style="color:#5FFF87">@</span><span style="color:#D787FF">DESKTOP-HQOPQI7</span><span style="color:#0087FF">]</span> <span style="color:#5CFF94">✓</span></div>
  <div style="white-space:nowrap;"><span style="color:#0087FF">└─[</span><span style="color:#FFFFFF">~/project/Blog</span><span style="color:#0087FF">]</span></div>
  <div style="white-space:nowrap;"><span style="color:#D787FF">$</span></div>
</div>
{{< /raw >}}




<!--more-->

## 效果与源代码

效果长这样（配色即下文代码中的真实色值）：

{{< raw >}}
<div style="background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,'Courier New',monospace;font-size:0.92rem;line-height:1.8;overflow-x:auto;">
  <div style="white-space:nowrap;"><span style="color:#0087FF">┌─[</span><span style="color:#FFD75F">2026-12-09 09:48:54.894</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">yzn</span><span style="color:#5FFF87">@</span><span style="color:#D787FF">DESKTOP-HQOPQI7</span><span style="color:#0087FF">]</span> <span style="color:#5CFF94">✓</span></div>
  <div style="white-space:nowrap;"><span style="color:#0087FF">└─[</span><span style="color:#FFFFFF">~/project/Blog</span><span style="color:#0087FF">]</span></div>
  <div style="white-space:nowrap;"><span style="color:#D787FF">$</span></div>
</div>
{{< /raw >}}

完整源代码如下，所有内容都写进 profile 一个文件里：

```powershell {title="Microsoft.PowerShell_profile.ps1" linenos=true}
# >>> dsh-prompt >>>
$script:PromptColor = @{
    Time    = "`e[38;2;255;215;95m"    # #FFD75F 金黄，时间戳
    User    = "`e[38;2;215;135;255m"   # #D787FF 淡紫，用户名与主机名
    At      = "`e[38;2;95;255;135m"    # #5FFF87 亮绿，@
    Bracket = "`e[38;2;0;135;255m"     # #0087FF 亮蓝，方括号与左侧边框
    Ok      = "`e[38;2;92;255;148m"    # #5CFF94 亮绿，✓
    Err     = "`e[38;2;224;108;117m"   # #E06C75 红，✗
    Dir     = "`e[38;2;255;255;255m"   # #FFFFFF 白色，路径
    Sign    = "`e[1;38;2;215;135;255m" # #D787FF 亮紫，$ 符号
    R       = "`e[0m"
}
$script:PromptBoxTop    = [string][char]0x250C   # ┌
$script:PromptBoxBottom = [string][char]0x2514   # └
$script:PromptDash      = [string][char]0x2500   # ─

function Get-ShortPath {
    param([string]$FullPath, [string]$HomeDir, [int]$MaxDepth = 3)

    if ($FullPath -eq $HomeDir) { return "~" }
    $isHome = $FullPath.StartsWith($HomeDir, [StringComparison]::OrdinalIgnoreCase)
    if ($isHome) { $rel = $FullPath.Substring($HomeDir.Length) } else { $rel = $FullPath }
    $rel = ($rel.TrimStart([char[]]('\', '/')) -replace '\\', '/').TrimEnd('/')

    if ($MaxDepth -gt 0 -and $rel -ne '') {
        $p = $rel.Split('/') | Where-Object { $_ -ne '' }
        if ($p.Count -gt $MaxDepth) { $rel = '.../' + ($p[-$MaxDepth..-1] -join '/') }
    }
    return $(if ($isHome) { "~/$rel" } else { $rel })
}

function prompt {
    # 必须在入口处捕获上一条命令的成败，函数体里任何成功语句都会重置 $?
    $prevOk = $?
    $prevExit = $LASTEXITCODE

    $c = $script:PromptColor
    $r     = $c.R
    $cTime = $c.Time; $cUser = $c.User; $cAt = $c.At
    $cBr   = $c.Bracket; $cDir = $c.Dir; $cSign = $c.Sign
    $isErr = -not ($prevOk -and ($null -eq $prevExit -or $prevExit -eq 0))
    $cMark = if ($isErr) { $c.Err } else { $c.Ok }
    $mark  = if ($isErr) { [char]0x2717 } else { [char]0x2713 }   # ✗ / ✓

    $time = "${cBr}[$cTime$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss.fff')${cBr}]$r"
    $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name.Split('\')[-1]
    $id   = "${cBr}[${cUser}${user}${cAt}@${cUser}$($env:COMPUTERNAME)${cBr}]$r"
    $dir  = Get-ShortPath -FullPath (Get-Location).ProviderPath -HomeDir $HOME -MaxDepth 3
    $path = "${cBr}[$cDir$dir${cBr}]$r"

    return "${cBr}$($script:PromptBoxTop)$($script:PromptDash)$r$time${cBr}$($script:PromptDash)$r$id $cMark$mark$r`n" +
           "${cBr}$($script:PromptBoxBottom)$($script:PromptDash)$r$path`n" +
           "$cSign`$$r "
}
# <<< dsh-prompt <<<
```

### 安装

profile 是 PowerShell 启动时自动执行的脚本，用 `$PROFILE` 查看它的路径：

```powershell
$PROFILE        # C:\Users\yzn\Documents\PowerShell\Microsoft.PowerShell_profile.ps1
Test-Path $PROFILE
```

文件不存在就新建：`New-Item -ItemType File -Path $PROFILE -Force`（首次可能需要允许执行本地脚本：`Set-ExecutionPolicy RemoteSigned -Scope CurrentUser`）。把上面的代码粘进去保存，新开终端自动生效；当前窗口用点号源重新加载：

```powershell
. $PROFILE
```

### 常用调整

都在代码开头几行：

- **换颜色**：改 `$script:PromptColor` 哈希表里的 RGB 值即可；
- **路径层级**：`Get-ShortPath` 的 `-MaxDepth 3` 改大显示更多层级，改 `0` 则完全不折叠；
- **去掉毫秒**：`yyyy-MM-dd HH:mm:ss.fff` 里的 `.fff` 删掉即可。

## 原理

### prompt 函数与 profile

PowerShell 每次渲染提示符时都会调用内置的 `prompt` 函数。它没有脚本文件、没有配置文件，就是普通的全局函数——在 profile 里重新定义一个同名函数即可完全覆盖默认的 `PS C:\>`。整个提示符（含 `$` 和换行）必须作为函数的返回值一次给出：

{{< admonition tip "不要用 Write-Host 分段打印" >}}
在 prompt 函数里用 `Write-Host` 分几段打印时，`$` 是「额外打印」的字符，PSReadLine 并不知道它存在，会把输入行另起一行。作为返回值给出时，PSReadLine 能正确算出提示符宽度，输入紧紧跟在 `$` 之后。末尾的空格就是 `$` 与输入之间的间隔。
{{< /admonition >}}

### 成败标记 ✓ / ✗

`$?` 表示上一条语句是否成功，`$LASTEXITCODE` 则是最后一个原生程序的退出码。二者结合才能准确判断：

{{< admonition warning "成败判断必须在函数入口" >}}
prompt 函数体里任何成功执行的语句都会把 `$?` 重置为真——所以只能在入口处读一次存进变量。同理，`$LASTEXITCODE` 是进程级残留值，外部命令失败后它会一直留着，不能单独拿来判断成败，要结合 `$?` 一起看。
{{< /admonition >}}

### 配色：24-bit ANSI 转义序列

Windows Terminal 与 PowerShell 7 都支持真彩色 ANSI 转义序列，格式为 `` `e[38;2;R;G;Bm ``（`` `e `` 是 PowerShell 7 的转义符，等价于 `[char]0x1B`）。把每种颜色集中定义成 `$script:PromptColor` 哈希表，想换主题改这一处即可。几个容易踩的细节：

- 哈希表键不能叫 `Path`——`$ht.Path` 会被 PowerShell 当成路径索引器解析，等价于 `$ht[$env:PATH]`，取到的颜色永远是错的，所以代码里用的是 `Dir`。
- 变量后紧跟 `(` 会被当成方法调用（`$cBr(...)`），所以插值时统一用 `${cBr}` 形式。
- 颜色直接写在某段颜色里的 `[` `]` 会被一起染成那段颜色，方括号想单独变色就得拆开拼接（如 `"${cBr}[$cTime...${cBr}]"`）。

### 边框与符号字符

边框字符 `┌ └ ─` 与 `✓ ✗` 建议用 `[char]0x250C` 这类码位构造，而不是直接写字面量——profile 万一被非 UTF-8 编码读取，字面量会变乱码，码位则不受影响。

### 路径缩写

`Get-ShortPath` 把家目录折叠成 `~`，层级过深时折叠成 `.../x/y/z`，避免提示符被长路径撑爆；非家目录保留盘符（如 `C:/Windows`）。
