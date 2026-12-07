## 内容写作纪律

- **写作时优先使用「写作指南」合集演示的写法**：新文章优先复用 `content/posts/` 中「写作指南」合集（math-formulas、code-blocks、content-containers、images-and-diagrams、echarts-charts、timeline-and-typeit、file-tree-demo、markdown-basics）已演示的语法与 shortcode——如提示用 admonition/Alert、图表用 Mermaid/ECharts、公式与多行环境遵循 math-formulas 的写法，保持全站风格一致；合集未覆盖的能力先补一篇指南文再使用。

## 临时文件存放纪律

- **临时产物统一放 `tmp/`**：会话产生的截图、临时构建、抓取数据等一律放仓库根的 `tmp/`（已在 `.gitignore` 忽略，不入库，可随时清理）；需要用户查看的文件（如验证截图）也放这里，并在回复中给出相对路径。不在仓库其他位置散落临时文件。
- **验证用构建输出到仓库外**：临时构建产物写隔离目录（如 `hugo --destination /tmp/blog-verify`），不要写 `public/`——`public/` 是部署产物目录，且 `hugo server` 默认渲染到磁盘（未加 `-M/--renderToMemory` 时），dev server 的热重建会与 `hugo` 构建互相覆盖，产生混入开发环境 URL 的脏产物。
- **部署前停掉 dev server**：`npm run deploy` 内含构建与推送，dev server 若在运行，其磁盘渲染可能覆盖刚构建的生产产物，造成竞态。
- **本地验证服务用完即停**：临时静态服务（如 `python3 -m http.server`）验证完即杀掉，不留常驻进程；用户已启动的 dev server 不代管、不代停。
