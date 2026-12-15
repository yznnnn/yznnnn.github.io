---
title: code-server 插件推荐：一套可复现的预装清单
date: 2026-12-15T10:15:00+08:00
draft: false
capitalize_titles: false
tags:
  - code-server
  - VS Code
  - 插件
  - Open VSX
---

code-server 的扩展市场走 Open VSX，可选的扩展比微软 Marketplace 少。
本文列出作者在 code-server 里常用的 18 个生产力扩展，并简单介绍它们的作用。

<!--more-->

## 插件列表

| 插件 | 扩展 ID | 版本 |
| --- | --- | --- |
| Chinese (Simplified) Language Pack | `ms-ceintl.vscode-language-pack-zh-hans` | 1.131.0 |
| Dracula Theme Official | `dracula-theme.theme-dracula` | 2.25.1 |
| Material Icon Theme | `pkief.material-icon-theme` | 5.40.0 |
| Office Viewer | `cweijan.vscode-office` | 4.2.3 |
| Rainbow CSV | `mechatroner.rainbow-csv` | 3.24.1 |
| Hex Editor | `ms-vscode.hexeditor` | 1.11.1 |
| Git Graph | `mhutchie.git-graph` | 1.30.0 |
| clangd | `llvm-vs-code-extensions.vscode-clangd` | 0.6.0 |
| CMake Tools | `ms-vscode.cmake-tools` | 1.25.10 |
| Python | `ms-python.python` | 2026.10.0 |
| Python Debugger | `ms-python.debugpy` | 2026.6.0 |
| Python Environments | `ms-python.vscode-python-envs` | 1.46.0 |
| ESLint | `dbaeumer.vscode-eslint` | 3.0.34 |
| Prettier | `esbenp.prettier-vscode` | 12.4.0 |
| Docker | `ms-azuretools.vscode-docker` | 2.0.0 |
| Container Tools | `ms-azuretools.vscode-containers` | 2.4.5 |
| Tinymist Typst | `myriad-dreamin.tinymist` | 0.15.12 |
| Cline | `saoudrizwan.claude-dev` | 4.1.27 |

其中 Container Tools 与 Python Environments 不在清单里，是安装 Docker、Python 时按扩展依赖从市场自动补装的。

## 各插件的作用

### 界面

- **Chinese (Simplified) Language Pack**：界面汉化，菜单、设置、命令面板都变中文；扩展自己的描述等元数据仍是英文，不随语言包翻译；
- **Dracula Theme Official**：深色配色主题，想换主题在设置里写扩展贡献的标签 `Dracula Theme`；
- **Material Icon Theme**：按文件类型给文件树加图标，设置里写 ID `material-icon-theme`。

### 文件与数据

- **Office Viewer**：把 docx、xlsx、pdf、markdown 直接渲染在编辑器标签页里，看图看表不用下载回本地；
- **Rainbow CSV**：CSV / TSV 按列着色，自带 RBQL 查询语法，小表可以就地筛选；
- **Hex Editor**：二进制文件的十六进制查看与编辑，排查固件、序列化数据时比 `xxd` 顺手。

### 版本控制

- **Git Graph**：把提交历史画成图，分支、标签、合并关系一目了然，右键即可 diff、检出、建分支。

### C/C++

- **clangd**：补全、跳转、诊断。扩展本身只是客户端，语言服务由服务端的 `clangd` 进程提供，服务端没装 clangd 就不会工作；
- **CMake Tools**：CMake 工程的配置、构建、调试入口，依赖服务端的 `cmake`。注意它默认打开含 `CMakeLists.txt` 的目录就自动 configure，会凭空写出 `build/`。

### Python

- **Python**：Python 语言支持、运行与 Jupyter 交互；
- **Python Debugger**：基于 debugpy 的断点调试；
- **Python Environments**：解释器与虚拟环境的发现、切换。

Pylance 不在 Open VSX，装不上，所以类型推断与补全质量明显弱于本地 VS Code——需要完整 Pylance 只能走 Remote - SSH 或本地。

### 前端

- **ESLint**：按项目自己的 ESLint 配置标错；
- **Prettier**：按项目配置格式化。

两者都只是壳，真正干活的 `eslint` / `prettier` 来自项目里的 `node_modules`，服务端要能跑 node。

### 容器

- **Docker**：侧边栏管理镜像、容器、卷与 compose 文件，依赖服务端的 docker CLI；
- **Container Tools**：Docker 扩展的依赖项，提供容器相关的视图与工具。

### 排版

- **Tinymist Typst**：Typst 的补全、跳转与实时预览，语言服务随扩展分发，不用另装 tinymist；命令行导出 PDF 另用 `typst` CLI。

### AI

- **Cline**：BYO key 的 agent 扩展，在侧边栏里读写文件、跑命令、调工具。本环境已预置三个 MCP：`playwright`（浏览器自动化）、`computer-use`（桌面控制）、`fetch`（网页转 Markdown），工具调用默认逐个确认。它没有界面本地化，设置里把 Preferred Language 选成简体中文只影响回复语言。
