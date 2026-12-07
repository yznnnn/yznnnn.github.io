---
title: Markdown 基础语法
date: 2026-12-06T10:00:00+08:00
tags:
  - 演示
  - FixIt
  - Markdown
categories:
  - 演示
collections:
  - 写作指南
---

FixIt 写作指南的第一篇：基础 Markdown 排版能力，包含强调、列表、表格、脚注等，以及 Goldmark 扩展语法。

<!--more-->

## 强调与链接

支持**加粗**、*斜体*、~~删除线~~、[链接](https://fixit.lruihao.cn/zh-cn/)、`行内代码`，以及快捷键样式 <kbd>Ctrl</kbd>+<kbd>C</kbd>。

Emoji 表情：:tada: :rocket: :cat: :coffee:（站点已开启 `enableEmoji`，可直接用短代码书写）。

> 引用文字：简洁、优雅且高效的 Hugo 主题。

## 列表

- 无序列表项
- 另一项
1. 有序列表项
2. 第二项

任务清单：

- [x] 初始化 Hugo + FixIt 站点
- [x] 配置 Gitea → GitHub 发布链路
- [ ] 写出第一篇正式博文

## 表格

| 左对齐 | 居中 | 右对齐 |
| :----- | :--: | -----: |
| 单元格 | 单元格 | 单元格 |
| Hugo | FixIt | KaTeX |

## 脚注

脚注演示[^note]。

[^note]: 这是一个脚注的内容，点击编号可跳转。

## Goldmark 扩展语法

站点 `markup.toml` 中启用的额外扩展，在 GitHub 上同样可以渲染：

- 高亮文本：==非常重要==
- 插入文本：++新增内容++
- 下标：H~2~O，上标：X^2^
- 定义列表：

术语一
: 术语一的定义内容。

术语二
: 术语二的定义内容。

## 其他

分隔线：

---

以上是基础语法。更多能力见后续文章：[数学公式](/posts/math-formulas/)、[代码块增强](/posts/code-blocks/) 等。
