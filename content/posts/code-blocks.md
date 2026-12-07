---
title: 代码块增强
date: 2026-12-06T10:20:00+08:00
tags:
  - 演示
  - FixIt
  - 代码块
categories:
  - 演示
collections:
  - 写作指南
---

FixIt 对代码块做了大量增强：标题、行号、高亮行、一键复制、标签页、超长折叠，以及基于代码围栏的交互式 JSON 查看器。

<!--more-->

## 普通代码块

自带复制按钮：

```bash
hugo new posts/my-post.md   # 新建文章
hugo server -D              # 本地预览
hugo --gc --minify          # 生产构建
```

## 标题、行号与高亮行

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

## 代码标签页

相同 `group` 的代码块自动合并成可切换的标签页：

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

## 超长代码折叠

`max_shown_lines` 控制默认显示行数，点击展开全部：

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

## 交互式 JSON 查看器

`json` 语言围栏自动渲染为可交互的 JSON 查看器（站点已开启 `[params.json_viewer]`），支持节点展开/折叠、复制、排序：

```json
{
  "name": "FixIt",
  "type": "hugo-theme",
  "features": {
    "math": "KaTeX 服务端渲染",
    "diagrams": ["Mermaid", "ECharts"],
    "search": "Pagefind 全文搜索"
  },
  "versions": {
    "fixit": "v1.0.0-rc.5",
    "hugo": "v0.171.1"
  }
}
```

还可以在围栏属性中对单个实例覆盖配置，例如展开深度、排序与边框：

```json {expand_depth=2, copyable=false, sort=true, boxed=false}
{
  "b": 2,
  "a": 1,
  "c": { "nested": true }
}
```

---

更多属性见 [FixIt 代码块文档](https://fixit.lruihao.cn/zh-cn/docs/content-management/markdown-syntax/extended/#code-block)。
