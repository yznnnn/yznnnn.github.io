---
title: 数学公式
date: 2026-12-06T10:10:00+08:00
tags:
  - 演示
  - FixIt
  - KaTeX
  - 数学
categories:
  - 演示
collections:
  - 写作指南
---

数学公式由 KaTeX 服务端渲染（Hugo `transform.ToMath`），无客户端闪烁，且支持一键复制 LaTeX 源码（`copy_tex`）。本文按学科展示常用公式的写法：微积分、概率论、线性代数与最优化。

<!--more-->

## 行内与块级

行内公式：欧拉恒等式 $e^{i\pi} + 1 = 0$，写在 `$...$` 中。

块级公式写在 `$$...$$` 中：

$$
e^{i\pi} + 1 = 0
$$

## 微积分

极限与导数定义：

$$
\lim_{x \to 0} \frac{\sin x}{x} = 1, \qquad f'(x) = \lim_{h \to 0} \frac{f(x+h) - f(x)}{h}
$$

牛顿-莱布尼茨公式与分部积分：

$$
\int_a^b f'(x) \, dx = f(b) - f(a), \qquad \int u \, dv = uv - \int v \, du
$$

高斯积分：

$$
\int_{-\infty}^{\infty} e^{-x^2} \, dx = \sqrt{\pi}
$$

泰勒级数（$e^x$ 的展开）：

$$
e^x = \sum_{n=0}^{\infty} \frac{x^n}{n!} = 1 + x + \frac{x^2}{2!} + \frac{x^3}{3!} + \cdots
$$

高斯公式（曲面积分）：

$$
\iiint_V \nabla \cdot \mathbf{F} \, dV = \oint_{\partial V} \mathbf{F} \cdot d\mathbf{S}
$$

## 概率论

正态分布的概率密度函数：

$$
f(x) = \frac{1}{\sigma\sqrt{2\pi}} \exp\left( -\frac{(x-\mu)^2}{2\sigma^2} \right)
$$

期望与方差：

$$
\mathbb{E}[X] = \sum_i p_i x_i, \qquad \mathrm{Var}(X) = \mathbb{E}\left[ (X - \mathbb{E}[X])^2 \right] = \mathbb{E}[X^2] - \mathbb{E}[X]^2
$$

贝叶斯公式：

$$
P(A \mid B) = \frac{P(B \mid A) \, P(A)}{P(B)}
$$

中心极限定理：

$$
\sqrt{n} \, \frac{\bar{X}_n - \mu}{\sigma} \xrightarrow{d} \mathcal{N}(0, 1)
$$

## 线性代数

矩阵乘法与行列式：

$$
\begin{pmatrix} a & b \\ c & d \end{pmatrix}
\begin{pmatrix} e & f \\ g & h \end{pmatrix} =
\begin{pmatrix} ae + bg & af + bh \\ ce + dg & cf + dh \end{pmatrix},
\qquad
\det \begin{pmatrix} a & b \\ c & d \end{pmatrix} = ad - bc
$$

特征值与特征向量：

$$
A \mathbf{v} = \lambda \mathbf{v}, \qquad \det(A - \lambda I) = 0
$$

奇异值分解（SVD）：

$$
A = U \Sigma V^* =
\begin{bmatrix} \mathbf{u}_1 & \cdots & \mathbf{u}_r \end{bmatrix}
\begin{bmatrix} \sigma_1 & & \\ & \ddots & \\ & & \sigma_r \end{bmatrix}
\begin{bmatrix} \mathbf{v}_1^* \\ \vdots \\ \mathbf{v}_r^* \end{bmatrix}
$$

向量范数：

$$
\| \mathbf{x} \|_2 = \sqrt{\sum_{i=1}^{n} x_i^2}, \qquad \| \mathbf{x} \|_1 = \sum_{i=1}^{n} |x_i|, \qquad \| \mathbf{x} \|_\infty = \max_i |x_i|
$$

## 最优化

无约束优化的梯度下降迭代式：

$$
\mathbf{x}_{k+1} = \mathbf{x}_k - \eta \, \nabla f(\mathbf{x}_k)
$$

凸优化问题的标准形式：

$$
\min_{x} \; f_0(x) \quad \text{s.t.} \quad f_i(x) \le 0, \; h_j(x) = 0
$$

拉格朗日函数与 KKT 条件（分段环境 `cases`）：

$$
\mathcal{L}(x, \lambda) = f_0(x) + \sum_i \lambda_i f_i(x) + \sum_j \mu_j h_j(x)
$$

$$
\begin{cases}
\nabla_x \mathcal{L}(x^*, \lambda^*, \mu^*) = 0 \\
f_i(x^*) \le 0, \quad \lambda_i^* \ge 0 \\
\lambda_i^* f_i(x^*) = 0
\end{cases}
$$

机器学习中的 softmax 与交叉熵损失：

$$
\mathrm{softmax}(z_i) = \frac{e^{z_i}}{\sum_j e^{z_j}}, \qquad H(p, q) = -\sum_i p_i \log q_i
$$

## 多行对齐

`aligned` 环境实现多行公式按等号对齐（线性回归 MSE 的梯度）：

$$
\begin{aligned}
L(w, b) &= \frac{1}{n} \sum_{i=1}^{n} (w x_i + b - y_i)^2 \\
\frac{\partial L}{\partial w} &= \frac{2}{n} \sum_{i=1}^{n} (w x_i + b - y_i) \, x_i \\
\frac{\partial L}{\partial b} &= \frac{2}{n} \sum_{i=1}^{n} (w x_i + b - y_i)
\end{aligned}
$$

`cases` 环境定义分段函数：

$$
\mathrm{sgn}(x) =
\begin{cases}
+1, & x > 0 \\
0, & x = 0 \\
-1, & x < 0
\end{cases}
$$

> [!NOTE] 写公式注意事项
> `$$` 块内不要出现**单独一行**的 `=` 或 `-`：那是 Markdown 的 Setext 标题语法，会把公式段落截断，导致 KaTeX 无法渲染（`\\` 还会被转义）。等号请写在公式行内。

---

公式语法参考 [KaTeX 支持列表](https://katex.org/docs/supported)。
