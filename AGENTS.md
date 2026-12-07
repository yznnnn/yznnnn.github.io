# AGENTS.md — 本仓库 AI Agent 工作约定

面向在本仓库工作的 AI agent。构建命令、目录结构、工具链版本见 [README.md](README.md)，全局通用规则见用户全局 AGENTS.md（`~/.dsh/AGENTS.md`），此处只记录本仓库特有的工作纪律。

## 临时文件存放纪律

- **临时产物统一放 `tmp/`**：会话产生的截图、临时构建、抓取数据等一律放仓库根的 `tmp/`（已在 `.gitignore` 忽略，不入库，可随时清理）；需要用户查看的文件（如验证截图）也放这里，并在回复中给出相对路径。不在仓库其他位置散落临时文件。
- **验证用构建输出到仓库外**：临时构建产物写隔离目录（如 `hugo --destination /tmp/blog-verify`），不要写 `public/`——`public/` 是部署产物目录，且 `hugo server` 默认渲染到磁盘（未加 `-M/--renderToMemory` 时），dev server 的热重建会与 `hugo` 构建互相覆盖，产生混入开发环境 URL 的脏产物。
- **部署前停掉 dev server**：`npm run deploy` 内含构建与推送，dev server 若在运行，其磁盘渲染可能覆盖刚构建的生产产物，造成竞态。
- **本地验证服务用完即停**：临时静态服务（如 `python3 -m http.server`）验证完即杀掉，不留常驻进程；用户已启动的 dev server 不代管、不代停。
