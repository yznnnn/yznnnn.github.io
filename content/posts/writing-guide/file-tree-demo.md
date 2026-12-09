---
title: 文件树
date: 2026-12-06T11:10:00+08:00
tags:
  - 演示
  - FixIt
  - 文件树
categories:
  - 演示
collections:
  - 写作指南
---

`file-tree` shortcode 渲染交互式文件树，支持四种数据源：内联内容、页面资源 / assets 数据文件、`data/filetree/` 数据目录、真实文件系统扫描（优先级从高到低，失败自动降级）。

<!--more-->

## 扫描真实目录

直接扫描本仓库的 `content/` 目录（构建时读取，站点上展示的就是真实的文件结构）：

{{< file-tree path="content" expand_level=-1 folder_slash=true name="content/" />}}

常用参数：`expand_level`（展开层级，-1 全展开）、`max_depth`（扫描深度）、`ignore_list` / `highlight_list`（忽略或高亮某些文件，逗号分隔）。

## 内联数据

直接在 shortcode 主体里写 YAML / JSON 树数据，适合展示虚拟项目结构：

{{< file-tree >}}
- name: my-project
  type: dir
  children:
    - name: src
      type: dir
      children:
        - name: index.ts
          type: file
        - name: utils.ts
          type: file
    - name: public
      type: dir
    - name: package.json
      type: file
    - name: README.md
      type: file
{{< /file-tree >}}

## 数据文件模式

把树数据放在页面资源或 `data/filetree/` 目录下，用 `file` / `data` 参数引用：

```markdown
{{</* file-tree file="data/example.yml" */>}}
{{</* file-tree data="example" */>}}
```

---

写作指南的源文件结构也可以直观看到——上面第一棵树就是 [基础语法](/posts/writing-guide/markdown-basics/) 等文章所在的目录。
