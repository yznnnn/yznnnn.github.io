---
title: Windows11 网络跃点数设置
date: 2026-12-09T09:00:00+08:00
draft: true
tags:
  - Windows11
  - 网络
  - 路由
categories:
  - 网络
---

多链路同时上网时，Windows11 靠跃点数决定流量走哪条：跃点数越小优先级越高，流量走有效路由中跃点数最小的一条，链路断开后自动切到下一条。

<!--more-->

## 什么是跃点数？

跃点数（Metric）是路由的成本值，用于在多条路由之间排定优先顺序：数值越小，优先级越高。电脑同时连着有线和 WiFi 时，路由表里有两条都能上网的默认路由（`0.0.0.0/0`）——假设 WiFi 的接口跃点是 10，有线是 35，10 小于 35，流量就优先走 WiFi；一旦 WiFi 断开，它的路由会自动从路由表消失，系统按同样的规则切到 35 的有线——所以只要调好跃点数，多链路就能自动切换，不需要任何脚本。

总跃点 = 路由跃点 + 接口跃点，通常路由跃点为 0，实际比的是接口跃点。

用 `Get-NetRoute` 查看当前默认路由：

```powershell
Get-NetRoute -DestinationPrefix '0.0.0.0/0'
```

{{< raw >}}
<pre style="margin:0;background:#0C0C0C;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,'Courier New',monospace;font-size:0.92rem;line-height:1.8;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#FFD75F">2026-12-09 13:43:48.559</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">yzn</span><span style="color:#5FFF87">@</span><span style="color:#D787FF">DESKTOP-HQOPQI7</span><span style="color:#0087FF">]</span> <span style="color:#5CFF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#FFFFFF">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">$</span> <span style="color:#16C60C">Get-NetRoute</span><span style="color:#CCCCCC"> -DestinationPrefix </span><span style="color:#F9F1A5">'0.0.0.0/0'</span>
<span style="color:#16C60C">ifIndex DestinationPrefix NextHop       RouteMetric ifMetric PolicyStore</span>
<span style="color:#16C60C">------- ----------------- ------------- ----------- -------- -----------</span>
<span style="color:#CCCCCC">23      0.0.0.0/0         10.147.48.246           0       10 ActiveStore</span>
<span style="color:#CCCCCC">71      0.0.0.0/0         192.168.0.1             0       35 ActiveStore</span></pre>
{{< /raw >}}

接口跃点为 10 的 ifIndex 23（iSecSP）优先出网。

## 设置

### 通过 PowerShell

用 `Set-NetIPInterface` 设置接口跃点数，需要管理员权限：

```powershell
Set-NetIPInterface -InterfaceAlias 'iSecSP' -InterfaceMetric 10
Set-NetIPInterface -InterfaceAlias '以太网 2' -InterfaceMetric 35
```

网卡别名以 `Get-NetAdapter` 的输出为准。修改立即生效，重启不失效，且同时覆盖 IPv4 和 IPv6 两份配置。

### 通过图形界面

打开网卡属性 → IPv4 → 高级，取消勾选「自动跃点」后手动填写接口跃点数。注意 IPv6 在另一份设置里，需要单独配置。

手动填写后 Windows11 不再根据链路速度自动调整，想恢复就重新勾上。
