---
title: Ubuntu 自定义终端提示符样式
date: 2026-12-09T11:40:00+08:00
draft: true
tags:
  - Ubuntu
  - Bash
  - 终端
  - 美化
categories:
  - 终端
---

在 Ubuntu 上不需要 oh-my-posh、starship 之类的主题工具，一段写在 `~/.bashrc` 里的 `PS1` 定义就能实现双行带时间戳的彩色提示符：第一行是「边框─[时间戳]─[用户名@主机名]」加表示上一条命令成败的 ✓ / ✗，第二行显示当前路径，第三行等待输入。方括号与边框亮蓝、时间戳金黄、用户名与主机淡紫、路径白色——与 [PowerShell 自定义终端提示符样式](/posts/powershell-custom-prompt/) 一文中的 Windows 版同款风格。

<!--more-->

## 效果与源代码

效果长这样（Ubuntu 24.04 + bash 5.2 实测，配色即下文代码中的真实色值）：

{{< raw >}}
<div style="background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,'Courier New',monospace;font-size:0.92rem;line-height:1.8;overflow-x:auto;">
  <div style="white-space:nowrap;"><span style="color:#0087FF">┌─[</span><span style="color:#D7D787">2026-12-09 11:27:03.504</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">root</span><span style="color:#69FF94">@</span><span style="color:#D787FF">da265d086262</span><span style="color:#0087FF">]</span> <span style="color:#69FF94">✓</span></div>
  <div style="white-space:nowrap;"><span style="color:#0087FF">└─[</span><span style="color:#F8F8F2">~</span><span style="color:#0087FF">]</span></div>
  <div style="white-space:nowrap;"><span style="color:#D787FF">#</span></div>
</div>
{{< /raw >}}

把下面整段追加到 `~/.bashrc` 末尾即可（`#` 与 `$` 会随当前用户身份自动切换）：

```bash {title="~/.bashrc 提示符片段" linenos=true}
# >>> dsh-prompt >>>
# 在 PS1 展开前先捕获上一条命令的退出码——
# PS1 里先执行的 $(date) 命令替换会把 $? 清零，直接比对着写会永远显示 ✓
PROMPT_COMMAND='__prompt_st=$?'

export PS1='\n\[\e[1;38;5;33m\]┌─\[\e[1;38;5;33m\][\[\e[38;5;186m\]$(date +%Y-%m-%d\ %H:%M:%S.%3N)\[\e[1;38;5;33m\]]─[\[\e[38;5;177m\]\u\[\e[38;5;10m\]@\[\e[38;5;177m\]\h\[\e[1;38;5;33m\]] $( [[ $__prompt_st -eq 0 ]] && echo "\[\e[1;38;5;10m\]✓" || echo "\[\e[1;38;5;9m\]✗" )\[\e[0m\]\n\[\e[1;38;5;33m\]└─[\[\e[38;5;7m\]\w\[\e[1;38;5;33m\]]\[\e[0m\]\n\[\e[1;38;5;177m\]\$\[\e[0m\] '
# <<< dsh-prompt <<<
```

### 安装

`~/.bashrc` 是 bash 每次启动交互 shell 时自动执行的脚本。把上面的片段追加进去：

```bash
cat >> ~/.bashrc <<'EOF'
（此处粘贴上面整段片段）
EOF
```

让当前窗口立即生效：

```bash
source ~/.bashrc
```

### 常用调整

- **换颜色**：改 `38;5;N` 里的 N 即可，常用色号：33 亮蓝、186 金黄、177 淡紫、7 白、10 亮绿、9 红；终端支持真彩色的话也可以写成 `38;2;R;G;B`（如 `38;2;255;215;95`）；
- **去掉毫秒**：`%H:%M:%S.%3N` 里的 `.%3N` 删掉即可；
- **去掉空行**：开头的 `\n` 是提示符上方的空行，不想要就删掉。

## 原理

### PS1 与提示符展开

bash 每次渲染提示符时都会对 `PS1` 做一轮「提示符展开」：先解码 `\u`（用户名）、`\h`（主机名）、`\w`（当前路径）、`\e`（ESC 字符）、`\$`（root 显示 `#`、普通用户显示 `$`）这类反斜杠转义，再对结果做参数展开与命令替换——所以 PS1 里的 `$(date ...)` 每次渲染都会重新执行，时间戳才是活的。

但双引号赋值会先做一轮普通展开：没加反斜杠的 `$?`、`$(date)` 在 `.bashrc` 加载那一刻就被求值并冻结；`\$`、`\$?` 这种带反斜杠的写法存进去的是字面量，渲染时照常生效。单引号则整段原样存储，不存在这个歧义——本文代码统一用单引号，想用双引号就必须逐个给 `$` 转义。

### 成败标记 ✓ / ✗

`$?` 表示上一条命令的退出码，但直接在 PS1 里比较 `$?` 会踩两个实测踩过的坑：

{{< admonition warning "双引号赋值会冻结 $?" >}}
`export PS1="...\$([[ $? -eq 0 ]] ...)"` 这种双引号写法里，忘了给 `$?` 加反斜杠的话，它会在 `.bashrc` 加载那一刻就被展开成当时的值（通常是 0）——之后无论命令成败，提示符永远显示 ✓。这个 bug 在我最初的容器环境里真实存在，`false` 之后提示符依然是绿的。
{{< /admonition >}}

{{< admonition warning "PS1 里的命令替换会清零 $?" >}}
即使 `$?` 存活了，PS1 展开时命令替换是按顺序执行的：`$(date ...)` 先跑且必然成功，跑完就把 shell 的 `$?` 覆盖成 0，排在后面的 `[[ $? -eq 0 ]]` 永远读到 0。和 [PowerShell 版](/posts/powershell-custom-prompt/)里「成败判断必须在 prompt 函数入口」是同一个坑。解法是用 `PROMPT_COMMAND`——bash 在渲染提示符前会执行它，入口第一句 `$?` 还未被任何东西污染：

```bash
PROMPT_COMMAND='__prompt_st=$?'
```
{{< /admonition >}}

### 配色：256 色 ANSI 转义序列

`\e[38;5;Nm` 把前景色设为 256 色板上的第 N 号颜色；`\e[0m` 复位。代码中各色号对应的渲染色值：33 → `#0087FF` 亮蓝、186 → `#D7D787` 金黄、177 → `#D787FF` 淡紫、10 → 亮绿、9 → 红、7 → 白（这几支系统色随终端主题略有差异）。

`\[` 和 `\]` 分别标记「不可打印序列」的起止，必须把颜色码整段包住：readline 靠它们计算提示符的实际宽度，漏掉的话光标位置和输入行会错位——这对应 PowerShell 版里「不要用 Write-Host 分段打印」的注意事项。命令替换输出里的 `\e`、`\[`、`\]` 也会被同样的规则再展开一轮，所以 `✓ / ✗` 的颜色码可以写在 `$( ... )` 内部的 `echo` 参数里。

### 时间戳毫秒与空格转义

`date +%Y-%m-%d\ %H:%M:%S.%3N` 中 `%3N` 输出毫秒（GNU date 扩展，Ubuntu 自带可用），格式串里的空格必须写成 `\ `，否则会被 shell 当作参数分隔符拆成两个参数。注意 `$(` 与 `[[` 之间的空格写在替换内部，属于普通命令文本，不影响命令替换的起始。
