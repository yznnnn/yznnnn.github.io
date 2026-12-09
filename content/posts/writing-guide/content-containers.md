---
title: 提示容器与折叠
date: 2026-12-06T10:40:00+08:00
tags:
  - 演示
  - FixIt
  - 提示容器
categories:
  - 演示
collections:
  - 写作指南
---

组织正文的四类容器：`admonition` 提示容器、Alert 警示块、`details` 折叠面板与 `tabs` 标签页。

<!--more-->

## Admonition 提示容器

`admonition` 支持 note / tip / info / warning / danger / quote 等类型：

{{< admonition note "提示" >}}
这是一个 `note` 类型的提示容器，正文支持 Markdown。
{{< /admonition >}}

{{< admonition tip "技巧" >}}
这是一个 `tip` 类型的提示容器。
{{< /admonition >}}

{{< admonition danger "危险" >}}
这是一个 `danger` 类型的提示容器。
{{< /admonition >}}

{{< admonition warning "注意" false >}}
第三个参数设为 `false` 时，容器默认折叠，点击标题展开。
{{< /admonition >}}

## Alert 警示块

纯 Markdown 语法，与 GitHub / Obsidian / Typora 兼容，适合轻量提示：

> [!NOTE]
> 突出显示用户应考虑的信息，即使只是浏览也应考虑。

> [!TIP]
> 可选信息，可帮助用户取得更大的成功。

自定义标题、可折叠（`+` 默认展开 / `-` 默认折叠）与嵌套：

> [!WARNING]+ 辐射危害
> 请勿在没有防护装备的情况下接近或操作。

> [!QUESTION]- 警示可以折叠吗？
> 是的！在可折叠警示中，内容在折叠时被隐藏。

> [!important] 嵌套示例
> > [!caution] 警示可以在警示中嵌套。
> > > [!tip] 甚至可以多层嵌套。

## Details 折叠面板

{{< details summary="点开查看隐藏内容" >}}
这是一个 `details` 折叠面板，适合放补充说明或剧透内容。
{{< /details >}}

## Tabs 标签页

{{< tabs "演示标签页" >}}
{{< tab "第一页" >}}
第一个标签页的内容，支持任意 Markdown 与 shortcode。
{{< /tab >}}
{{< tab "第二页" >}}
第二个标签页的内容。
{{< /tab >}}
{{< /tabs >}}

---

选择建议：需要图标和颜色的用 `admonition`；纯 Markdown 快速提示用 Alert；剧透/补充用 `details`；并列内容用 `tabs`。
