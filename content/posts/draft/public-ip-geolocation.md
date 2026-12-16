---
title: 公网 IP 与 IP 归属地是怎么查出来的
date: 2026-12-16T09:00:00+08:00
draft: true
capitalize_titles: false
tags:
  - 网络基础
  - 公网 IP
  - NAT
  - IP 归属地
  - GeoIP
---

网卡上的 192.168.0.108 只是路由器分发的内网地址，一台联网电脑真正的门牌——公网 IP 及其归属地，在本机上任何命令都查不到。
本文以 api.ip.sb、ipinfo.io 与 APNIC RDAP 的实测输出为例，完整介绍了公网 IP 的查询原理、归属地数据的三个来源与定位精度的真实边界。效果如下：

{{< raw >}}
<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#FFD75F">2026-12-16 08:58:41.203</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">yzn</span><span style="color:#5FFF87">@</span><span style="color:#D787FF">DESKTOP-HQOPQI7</span><span style="color:#0087FF">]</span> <span style="color:#5CFF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#FFFFFF">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">$</span> <span style="color:#F8F8F2">curl api.ip.sb/ip</span>
<span style="color:#5CFF94">116.226.67.71</span>
<span style="color:#D787FF">$</span> <span style="color:#F8F8F2">curl ipinfo.io/116.226.67.71/city</span>
<span style="color:#5CFF94">Shanghai</span>
<span style="color:#D787FF">$</span> <span style="color:#F8F8F2">curl ipinfo.io/116.226.67.71/org</span>
<span style="color:#5CFF94">AS4812 China Telecom (Group)</span></pre>
{{< /raw >}}

<!--more-->

## 本机为什么看不到公网 IP

现在家宽拨号都由路由器完成，电脑网卡上拿到的是路由器 DHCP 分发的地址。在 Windows 上敲 `ipconfig`：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#0087FF">┌─[</span><span style="color:#FFD75F">2026-12-16 08:58:12.115</span><span style="color:#0087FF">]─[</span><span style="color:#D787FF">yzn</span><span style="color:#5FFF87">@</span><span style="color:#D787FF">DESKTOP-HQOPQI7</span><span style="color:#0087FF">]</span> <span style="color:#5CFF94">✓</span>
<span style="color:#0087FF">└─[</span><span style="color:#FFFFFF">~</span><span style="color:#0087FF">]</span>
<span style="color:#D787FF">$</span> <span style="color:#F8F8F2">ipconfig</span>
<span style="color:#F8F8F2">以太网适配器 以太网:</span>
<span style="color:#F8F8F2">   IPv4 地址 . . . . . . . . . . . . : </span><span style="color:#5CFF94">192.168.0.108</span>
<span style="color:#5C6370">……（无线网卡、虚拟网卡等条目略）……</span></pre>

这个 `192.168.0.108` 属于私有地址段，只在局域网内有效，出了路由器就没人认识它。私有地址段的规划：

| 网段 | 地址范围 | 来源 |
| --- | --- | --- |
| `10.0.0.0/8` | 10.0.0.0 – 10.255.255.255 | RFC 1918 |
| `172.16.0.0/12` | 172.16.0.0 – 172.31.255.255 | RFC 1918 |
| `192.168.0.0/16` | 192.168.0.0 – 192.168.255.255 | RFC 1918 |
| `100.64.0.0/10` | 100.64.0.0 – 100.127.255.255 | RFC 6598，运营商级 NAT（CGNAT）专用 |

数据包离开内网时，源地址在路由器（或运营商出口）上被改写成公网 IP；回来的包再按映射表分发回内网设备，这就是 NAT。整条链路长这样：

```mermaid
flowchart LR
    PC[电脑<br/>192.168.0.108] -->|私网| RT[家宽路由器]
    RT -->|拨号地址| CG[运营商出口]
    CG -->|公网 IP| NET[互联网]
```

链路的最后一跳——路由器拨到的那个地址——未必落在你手里：多数宽带是独享公网 IP（NAT 只做一次）；部分运营商在出口再套一层 CGNAT，此时路由器 WAN 口拿到的也只是 `100.64.0.0/10` 里的城域地址。无论哪种，本机与公网 IP 之间隔着至少一层映射表，「我的公网 IP 是多少」这个问题的答案不在本机，只能向外部服务询问。

{{< admonition tip "判断自己是不是"真公网"" >}}
登录路由器管理页查看 WAN 口 IP：与 echo 服务回显的地址一致，就是独享公网（可被入站访问，做服务端无需打洞）；WAN 口是 `100.64.x.x` 或与回显不一致，说明处在 NAT/CGNAT 之后，对外提供服务要走打洞或内网穿透，可参考本站《[基于 VNT 搭建虚拟局域网](/posts/vnt-vps-networking/)》。
{{< /admonition >}}

## 公网 IP 是「问」出来的

最直接的办法是访问一个「回显服务」：TCP 连接的源 IP 无法伪造——伪造源地址的握手包收不到回应，连接建立不起来——所以回显服务在服务端读到的源地址就是你的公网出口 IP。几个常用服务实测：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#D787FF">$</span> <span style="color:#F8F8F2">curl api.ip.sb/ip</span>
<span style="color:#5CFF94">116.226.67.71</span>
<span style="color:#D787FF">$</span> <span style="color:#F8F8F2">curl ifconfig.me</span>
<span style="color:#5CFF94">116.226.67.71</span>
<span style="color:#D787FF">$</span> <span style="color:#F8F8F2">curl ipinfo.io/116.226.67.71/city</span>
<span style="color:#5CFF94">Shanghai</span></pre>

`api.ip.sb`、`ifconfig.me` 只回一行地址，适合在脚本里取值；把 IP 作为路径的一部分拼进 `ipinfo.io`，还能单独取出城市、ASN 等字段——「问出 IP」与「查归属地」在这里只是换了条路径。国内也有 myip.ipip.net 这类一句话同时给出 IP 与归属地的服务。没有 curl 的环境里，PowerShell 用 `Invoke-RestMethod`，手机和图形界面直接用浏览器访问这些服务的页面即可。

其实不止专门的回显服务——访问过的每一个网站，服务端都能看到同样的信息。httpbin.org 把这个「服务端视角」原样打印了出来：

```json {title="curl https://httpbin.org/get"}
{
  "headers": {
    "Accept": "*/*",
    "Host": "httpbin.org",
    "User-Agent": "curl/8.23.0"
  },
  "method": "GET",
  "origin": "116.226.67.71",
  "url": "https://httpbin.org/get"
}
```

`origin` 就是请求方的公网 IP，这是每次 HTTP 请求自带的、藏不掉的信息。社交平台展示的「IP 归属地」徽标，正是网站拿这个字段去查库的结果——公网 IP 对网站而言从来不是隐私字段，只能在「少留痕」上做文章。

{{< admonition warning "挂在反向代理后面的网站，别直接读 REMOTE_ADDR" >}}
服务端变量 `REMOTE_ADDR` 记录的是 TCP 直连对端，网站前面有 Nginx 等反代时它只会是代理的地址，真实访客 IP 在 `X-Forwarded-For` 请求头链里。但 XFF 的第一跳由客户端随意填写，可以伪造——只有「最后一个可信代理追加的值」才可用，需要把信任边界收敛到自己控制的代理白名单上，否则风控拿到的可能是攻击者想让你看到的 IP。
{{< /admonition >}}

## IP 归属地是「查」出来的

光有 IP 还不够，「中国 上海 上海」这个结论是从数据库查表得到的。归属地数据由三个层次叠加而成，粒度由粗到细：

1. **RIR 注册数据**：IANA 把 IPv4/IPv6 地址块按大区分配给五个地区互联网注册机构（RIR：APNIC、ARIN、RIPE NCC、LACNIC、AFRINIC），RIR 再逐级分配给运营商与企业。这层回答「哪个国家、哪个运营商」，精确到地址块、长期稳定，但到不了城市；
2. **GeoIP 库**：把地址块映射到城市，并借助 ASN 数据标注「机房还是家宽」，MaxMind GeoLite2 与开源的 ip2region 是这一层的代表；
3. **众包与测量修正**：探针测量、用户提交、公共热点数据把「分配地」校正成「使用地」，城市级精度主要靠这一层，也是商业库真正的壁垒。

```mermaid
flowchart LR
    IANA[IANA] --> RIR[RIR<br/>APNIC / ARIN / RIPE NCC 等]
    RIR --> ISP[运营商与企业<br/>整块登记]
    ISP --> GEO[GeoIP 库<br/>映射到城市与 ASN]
    CROWD[众包与测量数据] --> GEO
    GEO --> SVC[在线查询服务<br/>ipinfo.io / cip.cc]
```

### RDAP：查官方登记

whois 的现代替代是 RDAP——把注册数据以 RESTful JSON 提供，IANA 维护全局引导，各 RIR 自建服务端点，一条 curl 即可查到地址块的官方登记：

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#D787FF">$</span> <span style="color:#F8F8F2">curl -s https://rdap.apnic.net/ip/116.226.67.71</span>
<span style="color:#F8F8F2">{</span>
<span style="color:#F8F8F2">  "handle": </span><span style="color:#FFD75F">"116.224.0.0 - 116.239.255.255"</span><span style="color:#F8F8F2">,</span>
<span style="color:#F8F8F2">  "startAddress": "116.224.0.0",</span>
<span style="color:#F8F8F2">  "endAddress": "116.239.255.255",</span>
<span style="color:#F8F8F2">  "country": "CN",</span>
<span style="color:#F8F8F2">  "type": "ALLOCATED PORTABLE",</span>
<span style="color:#F8F8F2">  "name": </span><span style="color:#FFD75F">"CHINANET-SH"</span><span style="color:#F8F8F2">,</span>
<span style="color:#5C6370">……（分配日期、联系方式等字段略）……</span>
<span style="color:#F8F8F2">}</span></pre>

输出说明这整段 `116.224.0.0 – 116.239.255.255` 正式分配给中国电信上海省网（`ALLOCATED PORTABLE` 是跨区域正式分配，区别于临时使用）。至于块里的哪个地址今天在哪座城市拨号，注册表并不关心——那是下一层的事。

### 在线查询服务

把 GeoIP 库做成 API 就是常见的查询站点，两个有代表性的实测：

```json {title="curl https://ipinfo.io/116.226.67.71/json"}
{
  "ip": "116.226.67.71",
  "city": "Shanghai",
  "region": "Shanghai",
  "country": "CN",
  "loc": "31.2222,121.4581",
  "org": "AS4812 China Telecom (Group)",
  "postal": "200000",
  "timezone": "Asia/Shanghai"
}
```

<pre style="margin:0;background:#282A36;border:1px solid #30363d;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;overflow-x:auto;"><span style="color:#D787FF">$</span> <span style="color:#F8F8F2">curl cip.cc/116.226.67.71</span>
<span style="color:#F8F8F2">IP      : </span><span style="color:#5CFF94">116.226.67.71</span>
<span style="color:#F8F8F2">地址    : 中国 上海 上海</span>
<span style="color:#F8F8F2">运营商  : 电信</span>

<span style="color:#F8F8F2">数据二  : 中国 上海 上海 | 电信</span>
<span style="color:#F8F8F2">数据三  : 中国 上海 上海市 | 电信</span></pre>

两个细节值得注意：ipinfo 的 `org` 字段给出 ASN（AS4812，中国电信），「机房还是家宽」的判别就来自它；cip.cc 一并返回多份数据——同一个 IP 在不同数据源里粒度不同，可能到市，也可能到区县。在线服务方便但有限速与配额，日志分析这类大批量场景应当自建库。

## 自建归属地查询

两条主流路线，按需取用：

- **MaxMind GeoLite2**：免费提供 `GeoLite2-City`、`GeoLite2-Country`、`GeoLite2-ASN` 三个库，2024 年 8 月起需注册账户并生成 license key 才能下载。下载走 Basic 认证：

```bash
curl -u "$MM_ACCOUNT_ID:$MM_LICENSE_KEY" -o GeoLite2-City.tar.gz \
  "https://download.maxmind.com/geoip/databases/GeoLite2-City/download?suffix=tar.gz"
```

  城市级精度在免费库里属第一梯队，各类风控、统计框架的默认集成大多是它。

- **ip2region**：国产开源项目（[lionsoul2014/ip2region](https://github.com/lionsoul2014/ip2region)），自研 `xdb` 格式，整库约 11 MB 覆盖全部 IPv4，微秒级查询，提供十余种语言绑定。数据完全离线、查询不出网，适合服务端日志批量分析与不想外发 IP 的场景；v2 还支持自定义字段生成专属库文件。

两个库都是「文件 + 客户端」的形态：拿到库文件，各语言绑定按仓库示例初始化后查 IP 即可，无需搭建额外服务。

## 精度边界：为什么定位到不了你家门口

IP 定位的粒度上限由数据的用途决定——注册表管分配，库管「大概在哪」：

- **国家/大区级**：接近全对，RIR 分配本来就按国界划分；
- **城市级**：尽力而为。家宽地址块通常整段登记在市级机房，同一段的拨号用户共享同一个「城市」结论；
- **CGNAT**：二次 NAT 把「公网 IP ↔ 用户」变成多对一，定位只能落在出口所在城市；
- **移动网络**：手机流量多走省级网关出口，归属地常显示为省中心而非实际所在地；
- **机房与 VPS**：ASN 判定为数据中心，城市准确，但显然不是「人」所在的位置；
- **VPN / 代理**：查到的是出口服务器的位置，与你无关。

{{< admonition warning "没有街道级精度这回事" >}}
市面上「IP 精准定位到街道」的服务不可信：IP 与地理位置的对应只到地址块，而地址块的最小粒度也远大于街道。街道级定位来自 GPS、WiFi 热点与基站数据，且需要应用获得定位授权——与 IP 查询是两套完全不同的机制。另外 IPv6 下设备会按 RFC 4941 轮换临时地址，但前缀归属不变，定位逻辑与 IPv4 相同。
{{< /admonition >}}

## 写在最后

公网 IP 靠「问」——回显服务读 TCP 源地址；归属地靠「查」——RIR 登记表、GeoIP 库与众包修正逐层叠出结论。理解了这两个动作，很多日常现象就一目了然：为什么 `ipconfig` 永远查不到公网 IP，为什么平台展示的归属地只到省，为什么 VPN 一开位置就「搬了家」。对站长而言，日志里那串 IP 值得查一次归属地——GeoLite2 或 ip2region 自建一个，就不必把访客 IP 发给第三方 API 了。
