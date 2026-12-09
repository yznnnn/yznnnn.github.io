## 内容写作纪律

- **写作时优先使用「写作指南」合集演示的写法**：新文章优先复用 `content/posts/` 中「写作指南」合集（math-formulas、code-blocks、content-containers、images-and-diagrams、echarts-charts、timeline-and-typeit、file-tree-demo、markdown-basics、html-and-style）已演示的语法与 shortcode——如提示用 admonition/Alert、图表用 Mermaid/ECharts、公式与多行环境遵循 math-formulas 的写法，保持全站风格一致；合集未覆盖的能力先补一篇指南文再使用。
- **front matter 的 date 不得晚于当前时间**：写文章前先取当前时间（`Get-Date`），date 填当前时刻之前的时间——Hugo 默认不构建"未来"的文章（`buildFuture` 未开启），date 晚于当前时间会导致文章不显示在页面上。
- **摘要保持纯文字**：`<!--more-->` 之前的摘要不放代码块、演示组件等富内容，用一句话文字描述；示例与演示都放正文。
- **效果演示用带色 HTML 而非代码块**：终端、界面等"渲染效果"优先用原生 HTML 或 `raw`/`style` shortcode 呈现真实配色（写法见「写作指南」的 html-and-style），不要用 text 代码块代替。

## 临时文件存放纪律

- **临时产物统一放 `tmp/`**：会话产生的截图、临时构建、抓取数据等一律放仓库根的 `tmp/`（已在 `.gitignore` 忽略，不入库，可随时清理）；需要用户查看的文件（如验证截图）也放这里，并在回复中给出相对路径。不在仓库其他位置散落临时文件。
- **验证用构建输出到仓库外**：临时构建产物写隔离目录（如 `hugo --destination /tmp/blog-verify`），不要写 `public/`——`public/` 是部署产物目录，且 `hugo server` 默认渲染到磁盘（未加 `-M/--renderToMemory` 时），dev server 的热重建会与 `hugo` 构建互相覆盖，产生混入开发环境 URL 的脏产物。
- **部署前停掉 dev server**：`npm run deploy` 内含构建与推送，dev server 若在运行，其磁盘渲染可能覆盖刚构建的生产产物，造成竞态。
- **本地验证服务用完即停**：临时静态服务（如 `python3 -m http.server`）验证完即杀掉，不留常驻进程；用户已启动的 dev server 不代管、不代停。

## 构建与排查纪律

- **Hugo 统一通过 npm 脚本调用**：一律用 `package.json` 里的 npm 脚本（`npm run build` / `npm run server` / `npm run new` / `npm run deploy`），它们经 `scripts/run.mjs` 把锁定的 `.environment` 工具链（含 hugo 与 Dart Sass）置于 PATH 最前；不要直接敲 `hugo`（不在 PATH，且会缺 Dart Sass）。附加参数用 `--` 转发，如 `npm run build -- --destination <目录>`。
- **验证构建追加隔离 destination**：验证渲染用 `npm run build -- --destination <仓库外隔离目录>`，产物不写进 `public/`（`public/` 是部署产物目录）；已实测 `--` 转发会覆盖输出目录，`public/` 不受影响。
- **构建卡住先查残留进程，勿盲目重试**：hugo 构建长时间零输出、CPU 不增长时，先 `Get-Process -Name hugo,dart` 查残留——卡死进程持有 `.hugo_build.lock` 会阻塞后续所有构建排队等锁。杀掉残留进程后重建即恢复；`--noBuildLock` 能秒过可作为锁竞争的判据。
