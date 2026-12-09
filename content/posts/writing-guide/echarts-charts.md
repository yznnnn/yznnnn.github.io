---
title: ECharts 交互图表
date: 2026-12-06T11:00:00+08:00
tags:
  - 演示
  - FixIt
  - ECharts
categories:
  - 演示
collections:
  - 写作指南
---

`echarts` shortcode / 代码围栏基于 [ECharts](https://echarts.apache.org/) 提供交互式数据可视化，直接以 JSON、YAML 或 TOML 书写图表配置，主题自动适配明暗模式。

<!--more-->

## 折线图

推荐使用 ```` ```echarts ```` 代码围栏写法：

```echarts
{
  "title": {
    "text": "本周写作字数",
    "top": "2%",
    "left": "center"
  },
  "tooltip": {
    "trigger": "axis"
  },
  "legend": {
    "data": ["博文", "笔记"],
    "top": "10%"
  },
  "grid": {
    "left": "5%",
    "right": "5%",
    "bottom": "5%",
    "top": "20%",
    "containLabel": true
  },
  "toolbox": {
    "left": "left",
    "feature": {
      "saveAsImage": {
        "title": "保存为图片"
      }
    }
  },
  "xAxis": {
    "type": "category",
    "boundaryGap": false,
    "data": ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
  },
  "yAxis": {
    "type": "value"
  },
  "series": [
    {
      "name": "博文",
      "type": "line",
      "stack": "总量",
      "data": [120, 132, 101, 134, 90, 230, 210]
    },
    {
      "name": "笔记",
      "type": "line",
      "stack": "总量",
      "data": [220, 182, 191, 234, 290, 330, 310]
    }
  ]
}
```

## 饼图

```echarts
{
  "title": {
    "text": "写作指南文章分类",
    "top": "2%",
    "left": "center"
  },
  "tooltip": {
    "trigger": "item"
  },
  "legend": {
    "orient": "vertical",
    "left": "left",
    "top": "15%"
  },
  "series": [
    {
      "name": "分类",
      "type": "pie",
      "radius": "60%",
      "top": "12%",
      "data": [
        { "value": 1, "name": "Markdown 语法" },
        { "value": 1, "name": "数学公式" },
        { "value": 2, "name": "代码与 JSON" },
        { "value": 2, "name": "图表可视化" },
        { "value": 3, "name": "组件与动效" }
      ],
      "emphasis": {
        "itemStyle": {
          "shadowBlur": 10,
          "shadowOffsetX": 0,
          "shadowColor": "rgba(0, 0, 0, 0.5)"
        }
      }
    }
  ]
}
```

## 其他写法

也可以用 shortcode 形式，或把配置抽到 `data/echarts/*.json` 后通过 `data` 参数引用，适合复用大段配置。

ECharts 支持折线、柱状、散点、K 线、盒形、地图、热力图、关系图、treemap、旭日图等几十种图表，完整清单见 [ECharts 官方示例](https://echarts.apache.org/examples/zh/)。
