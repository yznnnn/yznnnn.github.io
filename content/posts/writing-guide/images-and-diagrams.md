---
title: 图片与图表
date: 2026-12-06T10:30:00+08:00
tags:
  - 演示
  - FixIt
  - Mermaid
categories:
  - 演示
collections:
  - 写作指南
---

`image` shortcode 负责图片展示（多尺寸 WebP、懒加载、灯箱预览），Mermaid 负责各类图表（流程图、时序图、饼图等），两者都适配暗黑模式。

<!--more-->

## 图片

`image` shortcode 自动生成多尺寸 WebP、懒加载，并支持点击灯箱预览：

{{< image src="/images/avatar.jpg" caption="图注：自动懒加载 + 灯箱预览" >}}

通过 `width` / `height` 参数控制显示尺寸（单位像素）：

{{< image src="/images/avatar.jpg" width="300" caption="图注：width=300" >}}

## Mermaid 流程图

本站 Mermaid 配置为 `handDrawn` 风格，内置 pan/zoom、下载 SVG 等交互，暗色模式自动切换主题：

```mermaid
flowchart LR
    A[本地写作] --> B[Gitea 内网仓库]
    B -- push mirror --> C[GitHub]
    C --> D[GitHub Pages 国际访问]
    C --> E[EdgeOne Pages 国内 CDN]
```

## Mermaid 时序图

```mermaid
sequenceDiagram
    participant W as 写作者
    participant G as Gitea
    participant H as GitHub
    W->>G: git push
    G->>H: push mirror 同步
    H->>H: Pages 自动构建
    H-->>W: 站点更新完成
```

## Mermaid 饼图

```mermaid
pie title 写作指南文章占比
    "Markdown 语法" : 1
    "数学公式" : 1
    "代码与图表" : 4
    "组件与动效" : 3
```

---

更多图表类型见 [FixIt 图表支持](https://fixit.lruihao.cn/zh-cn/docs/content-management/diagrams-support/) 与 [ECharts 交互图表](/posts/writing-guide/echarts-charts/) 一文。
