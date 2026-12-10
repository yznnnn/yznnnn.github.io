## 内容写作纪律

- **写作时优先使用「写作指南」合集演示的写法**：新文章优先复用 `content/posts/writing-guide/` 中「写作指南」合集（math-formulas、code-blocks、content-containers、images-and-diagrams、echarts-charts、timeline-and-typeit、file-tree-demo、markdown-basics、html-and-style）已演示的语法与 shortcode——如提示用 admonition/Alert、图表用 Mermaid/ECharts、公式与多行环境遵循 math-formulas 的写法，保持全站风格一致；合集未覆盖的能力先补一篇指南文再使用。
- **front matter 的 date 不得晚于当前时间**：写文章前先取当前时间（`Get-Date`），date 填当前时刻之前的时间——Hugo 默认不构建"未来"的文章（`buildFuture` 未开启），date 晚于当前时间会导致文章不显示在页面上。
- **摘要一句话纯文字，50~80 字为宜、100 字封顶**：`<!--more-->` 之前写一句话摘要，句式为「背景/动机（可省）+ 这篇做什么」，不展开正文细节（三行布局、逐项配色、参数清单等演示细节属于正文）；彻底纯文字——不放代码块、演示组件，也不用行内 code span 与任何链接；风格基准参照「写作指南」合集各篇摘要；示例与演示都放正文。
- **效果演示用带色 HTML 而非代码块**：终端、界面等"渲染效果"优先用原生 HTML 或 `raw`/`style` shortcode 呈现真实配色（写法见「写作指南」的 html-and-style），不要用 text 代码块代替。
- **带色终端的多列对齐必须用 `<pre>` 容器**：`npm run build` 带 `--minify`，会把普通元素（含 `white-space:pre` 的 div）里的连续空格折叠成一个，div + `white-space:nowrap` 根本保不住列对齐（dev server 无 `--minify` 所以本地看不出差异）；对齐需求要用真实的 `<pre>` 元素装各行（minifier 保留 pre 内空白），行内配色仍用 span（写法见 windows-route-metric）。
- **安装/配置类文章的验证章节实际跑 Demo**：不用 pkg-config 查版本这类旁证，写一个可直接复制的最小测试程序实际运行验证——先给测试工程文件树（`file-tree` shortcode 内联模式，含 CMake 生成的 `build/`），再贴最小源码与构建命令，运行结果用带色 HTML 终端呈现真实提示符与输出（写法见 paho-mqtt-cpp-ubuntu-source-install、opencv-ubuntu-source-install）；正文里的说明性文字能下放到代码注释的就下放。

## 临时文件存放纪律

- **临时产物统一放 `tmp/`**：会话产生的截图、临时构建、抓取数据等一律放仓库根的 `tmp/`（已在 `.gitignore` 忽略，不入库，可随时清理）；需要用户查看的文件（如验证截图）也放这里，并在回复中给出相对路径。不在仓库其他位置散落临时文件。
- **验证用构建输出到仓库外**：临时构建产物写隔离目录（如 `hugo --destination /tmp/blog-verify`），不要写 `public/`——`public/` 是部署产物目录，且 `hugo server` 默认渲染到磁盘（未加 `-M/--renderToMemory` 时），dev server 的热重建会与 `hugo` 构建互相覆盖，产生混入开发环境 URL 的脏产物。
- **部署前停掉 dev server**：`npm run deploy` 内含构建与推送，dev server 若在运行，其磁盘渲染可能覆盖刚构建的生产产物，造成竞态。
- **本地验证服务用完即停**：临时静态服务（如 `python3 -m http.server`）验证完即杀掉，不留常驻进程；用户已启动的 dev server 不代管、不代停。

## 构建与排查纪律

- **Hugo 统一通过 npm 脚本调用**：一律用 `package.json` 里的 npm 脚本（`npm run build` / `npm run server` / `npm run new` / `npm run deploy`），它们经 `scripts/run.mjs` 把锁定的 `.environment` 工具链（含 hugo 与 Dart Sass）置于 PATH 最前；不要直接敲 `hugo`（不在 PATH，且会缺 Dart Sass）。附加参数用 `--` 转发，如 `npm run build -- --destination <目录>`。
- **验证构建追加隔离 destination**：验证渲染用 `npm run build -- --destination <仓库外隔离目录>`，产物不写进 `public/`（`public/` 是部署产物目录）；已实测 `--` 转发会覆盖输出目录，`public/` 不受影响。
- **构建卡住先查残留进程，勿盲目重试**：hugo 构建长时间零输出、CPU 不增长时，先 `Get-Process -Name hugo,dart` 查残留——卡死进程持有 `.hugo_build.lock` 会阻塞后续所有构建排队等锁。杀掉残留进程后重建即恢复；`--noBuildLock` 能秒过可作为锁竞争的判据。
- **Agent 后台验证构建必须确认完成并清点残留**：验证构建与用户 dev server 共用全站唯一的 `.hugo_build.lock`（`--destination` 只隔离产物目录，不隔离锁），后台发起的验证构建要等命令真正退出并确认无 hugo/dart 残留——残留的卡死进程会让用户随后启动的 dev server 等锁空转，表现为启动后长时间零输出（2026-12-09 实测：一次卡死的后台验证构建让 dev server 空等 23 秒后被用户按停）。
