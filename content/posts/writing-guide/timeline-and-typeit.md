---
title: 时间线与打字机
date: 2026-12-06T10:50:00+08:00
tags:
  - 演示
  - FixIt
  - 动效
categories:
  - 演示
collections:
  - 写作指南
---

两类"动"的内容：`timeline` shortcode 展示时间线，`typeit` shortcode 基于 [TypeIt](https://typeitjs.com/) 提供打字动画。

<!--more-->

## 时间线

{{< timeline >}}
events:
  - timestamp: 2026-12-06
    content: 初始化 **Hugo + FixIt** 博客，版本锁定 hugo 0.171.1 / FixIt v1.0.0-rc.5 / dart-sass 1.99.0。
  - timestamp: 2026-12-06
    content: 编写 FixIt 写作指南系列，拆分为合集文章。
  - timestamp: 2026-12-07
    content: 发布第一篇正式博文。
  - timestamp: 2026-12-31
    content: 接入 GitHub Pages 与 EdgeOne Pages 双端发布。
{{< /timeline >}}

## 打字动画

最简单的用法，内容支持 Markdown：

{{< typeit >}}
这一段带有基于 [TypeIt](https://typeitjs.com/) 的 **打字动画**……
{{< /typeit >}}

自定义 HTML 标签与打字速度（`speed` 单位毫秒）：

{{< typeit tag=h4 speed=60 >}}
我是一个 h4 标题，打字速度 60ms。
{{< /typeit >}}

代码内容打字（`code` 参数指定语言，带语法高亮）：

{{< typeit code=java >}}
public class HelloWorld {
    public static void main(String []args) {
        System.out.println("Hello World");
    }
}
{{< /typeit >}}

分组打字：相同 `group` 的内容按顺序开始动画。

{{< typeit group=demo >}}
**首先**，这个段落开始。
{{< /typeit >}}

{{< typeit group=demo >}}
**然后**，这个段落才开始。
{{< /typeit >}}

循环打字（`loop=true` 打完自动重来）：

{{< typeit loop=true >}}
这个段落将会循环播放……
{{< /typeit >}}

---

参数全集见 [Typeit Shortcode 文档](https://fixit.lruihao.cn/zh-cn/docs/content-management/shortcodes/extended/typeit/)。
