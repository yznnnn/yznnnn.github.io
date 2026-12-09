---
title: HTML 与自定义样式
date: 2026-12-09T10:00:00+08:00
tags:
  - 演示
  - FixIt
  - HTML
  - 样式
categories:
  - 演示
collections:
  - 写作指南
---

站点已开启 Goldmark 的 `unsafe` 渲染（`markup.toml` 中 `unsafe = true`），Markdown 里可以直接写原生 HTML。配合 FixIt 的 `raw` 与 `style` 两个扩展 shortcode，可以在文章中嵌入 Markdown 无法表达的排版与配色。

<!--more-->

## 直接写原生 HTML

HTML 块会被原样输出，内联 HTML 也可以混在段落里。适合一次性、无交互的静态排版，比如一个带颜色的终端模拟：

```html
<div style="background:#0d1117;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;">
  <div><span style="color:#0087FF">┌─[</span><span style="color:#FFD75F">2026-12-09 09:48:54.894</span><span style="color:#0087FF">]</span></div>
  <div><span style="color:#FFFFFF">~/project/Blog</span></div>
</div>
```

实际渲染：

<div style="background:#0d1117;border-radius:8px;padding:14px 18px;font-family:Consolas,monospace;line-height:1.7;">
  <div><span style="color:#0087FF">┌─[</span><span style="color:#FFD75F">2026-12-09 09:48:54.894</span><span style="color:#0087FF">]</span></div>
  <div><span style="color:#FFFFFF">~/project/Blog</span></div>
</div>

注意：HTML 块内部不经过 Markdown 解析，换行需要自己用 `<div>` / `<br>` 组织，不要指望两个空格或空行。

## raw Shortcode

`raw` 把内部内容**原样**输出到 `.fi-raw` 包裹元素里，完全绕过 Markdown 处理——适合内容里有会被 Markdown 误解析的字符（如下划线、星号、`&`）的场景：

```html
{{</* raw >}}
<div style="color:#0087FF">snake_case 与 *星号* 都不会被解析</div>
{{< /raw */>}}
```

## style Shortcode

`style` 的第一个参数是 CSS 声明，作用于生成的带唯一 id 的包裹元素（默认 `div`，第二个参数可换标签），内部内容仍按 Markdown 渲染：

```html
{{</* style "background:#fff7e6;border-left:4px solid #ffa940;padding:8px 14px;" >}}
**包裹元素上的 CSS**，内部还是 Markdown。
{{< /style */>}}
```

实际渲染：

{{< style "background:#fff7e6;border-left:4px solid #ffa940;padding:8px 14px;" >}}
**包裹元素上的 CSS**，内部还是 Markdown。
{{< /style >}}

## 选择建议

- 纯静态 HTML 排版：直接写 HTML 块，最简单；
- 内容含 Markdown 特殊字符：用 `raw`；
- 想保留内部 Markdown 又要给容器加样式：用 `style`。

更多见 [FixIt 扩展 Shortcodes 文档](https://fixit.lruihao.cn/zh-cn/docs/content-management/shortcodes/extended/introduction/)。
