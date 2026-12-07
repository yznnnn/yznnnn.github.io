---
title: Hello World
date: 2026-12-06T10:00:00+08:00
tags:
  - 演示
  - FixIt
categories:
  - 演示
# 合集：左侧栏合集列表按键归类文章，见 params.toml 的 collection_list
collections:
  - 演示
# 更多 front matter：https://fixit.lruihao.cn/zh-cn/docs/content-management/front-matter/
---

欢迎使用 Hugo FixIt！这篇博文用来演示主题的排版能力，包含基础 Markdown、数学公式、代码块、图片、图表和各类扩展 shortcode。

<!--more-->

## 基础 Markdown

支持**加粗**、*斜体*、~~删除线~~、[链接](https://fixit.lruihao.cn/zh-cn/)、`行内代码`，以及快捷键样式 <kbd>Ctrl</kbd>+<kbd>C</kbd>。

Emoji 表情：:tada: :rocket: :cat: :coffee:

> 引用文字：简洁、优雅且高效的 Hugo 主题。

- 无序列表项
1. 有序列表项

任务清单：

- [x] 初始化 Hugo + FixIt 站点
- [x] 配置 Gitea → GitHub 发布链路
- [ ] 写出第一篇正式博文

表格：

| 左对齐 | 居中 | 右对齐 |
| :----- | :--: | -----: |
| 单元格 | 单元格 | 单元格 |
| Hugo | FixIt | KaTeX |

脚注演示[^note]。

[^note]: 这是一个脚注的内容，点击编号可跳转。

## 数学公式

数学公式由 KaTeX 服务端渲染（Hugo `transform.ToMath`），无客户端闪烁。

行内公式：欧拉恒等式 $e^{i\pi} + 1 = 0$。

块级公式（高斯积分）：

$$
\int_{-\infty}^{\infty} e^{-x^2} \, dx = \sqrt{\pi}
$$

## 代码块

普通代码块，自带复制按钮：

```bash
hugo new posts/my-post.md   # 新建文章
hugo server -D              # 本地预览
hugo --gc --minify          # 生产构建
```

带标题、行号与高亮行：

```python {title="快速排序示例" linenos=true linenostart=1 hl_lines=[3]}
def quicksort(arr):
    if len(arr) <= 1:
        return arr  # 这一行被高亮
    pivot = arr[len(arr) // 2]
    left = [x for x in arr if x < pivot]
    middle = [x for x in arr if x == pivot]
    right = [x for x in arr if x > pivot]
    return quicksort(left) + middle + quicksort(right)
```

代码标签页：相同 `group` 的代码块自动合并成可切换的标签页。

```go {group="hello-fixit" name="Go" title="main.go"}
package main

import "fmt"

func main() {
    fmt.Println("Hello, FixIt!")
}
```

```typescript {group="hello-fixit" name="TypeScript" title="hello.ts"}
const greeting: string = "Hello, FixIt!";
console.log(greeting);
```

超长代码自动折叠（仅显示前几行，点击展开）：

```javascript {title="折叠演示" max_shown_lines=6}
// 下面是很长的代码，默认只显示 6 行
const features = [
  "KaTeX 数学公式",
  "代码块增强（标题、行号、高亮、折叠、复制）",
  "Mermaid 图表",
  "图片懒加载与灯箱",
  "admonition 提示容器",
  "details 折叠面板",
  "tabs 标签页",
  "timeline 时间线",
  "暗黑模式",
  "全文搜索",
];
console.log(features.join("\n"));
```

## 图片

`image` shortcode 自动生成多尺寸 WebP、懒加载，并支持点击灯箱预览：

{{< image src="/images/avatar.jpg" caption="图注：自动懒加载 + 灯箱预览" >}}

通过 `width` / `height` 参数控制显示尺寸（单位像素）：

{{< image src="/images/avatar.jpg" width="300" caption="图注：width=300" >}}

## 图表

Mermaid 图表内置 pan/zoom、下载 SVG 等交互，暗色模式自动切换：

```mermaid
flowchart LR
    A[本地写作] --> B[Gitea 内网仓库]
    B -- push mirror --> C[GitHub]
    C --> D[GitHub Pages 国际访问]
    C --> E[EdgeOne Pages 国内 CDN]
```

## 提示容器

`admonition` 支持 note / tip / info / warning / danger / quote 等类型：

{{< admonition note "提示" >}}
这是一个 `note` 类型的提示容器，正文支持 Markdown。
{{< /admonition >}}

{{< admonition warning "注意" false >}}
第三个参数设为 `false` 时，容器默认折叠。
{{< /admonition >}}

### Alert 警示块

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

## 折叠面板

{{< details summary="点开查看隐藏内容" >}}
这是一个 `details` 折叠面板，适合放补充说明或剧透内容。
{{< /details >}}

## 标签页

{{< tabs "演示标签页" >}}
{{< tab "第一页" >}}
第一个标签页的内容，支持任意 Markdown 与 shortcode。
{{< /tab >}}
{{< tab "第二页" >}}
第二个标签页的内容。
{{< /tab >}}
{{< /tabs >}}

## 时间线

{{< timeline >}}
events:
  - timestamp: 2026-12-06
    content: 初始化 **Hugo + FixIt** 博客，版本锁定 hugo 0.171.1 / FixIt v1.0.0-rc.5 / dart-sass 1.99.0。
  - timestamp: 2026-12-07
    content: 发布第一篇正式博文。
  - timestamp: 2026-12-31
    content: 接入 GitHub Pages 与 EdgeOne Pages 双端发布。
{{< /timeline >}}

---

以上。更多能力见 [FixIt 主题文档](https://fixit.lruihao.cn/zh-cn/docs/)。
