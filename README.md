# Blog

基于 [Hugo](https://gohugo.io/) + [FixIt](https://github.com/hugo-fixit/FixIt) 主题的个人博客。全链路版本锁定，构建可复现。

## 版本锁定

| 组件       | 版本        | 锁定方式                                                                               |
| ---------- | ----------- | -------------------------------------------------------------------------------------- |
| Hugo       | 0.171.1     | 本地二进制 `.environment/hugo`（Windows 为 `.exe`；`npm run init` 恢复，不入库） |
| Dart Sass  | 1.99.0      | 本地二进制 `.environment/`（FixIt v1 构建必需，`npm run init` 恢复）               |
| FixIt 主题 | v1.0.0-rc.5 | 整树放入 `themes/FixIt`，随仓库入库（构建不依赖 GitHub）                             |
| CI Hugo    | 0.171.1     | `.github/workflows/deploy.yml` 中硬编码                                              |

## 目录结构

```text
├── .environment/          # 本地工具链（gitignore，不入库）
├── .github/workflows/     # GitHub Pages 自动部署
├── assets/                # 自定义样式（assets/scss/custom.scss）与脚本
├── archetypes/            # 新建文章的模板
├── config/
│   ├── _default/          # 基础配置（hugo/params/markup/menus...）
│   ├── development/       # 开发环境覆盖
│   └── production/        # 生产环境覆盖（站点标题、作者信息在此修改）
├── content/
│   ├── authors/           # 作者归档页
│   └── posts/             # 博文
└── themes/FixIt/          # 主题（v1.0.0-rc.5 整树入库，勿手动修改）
```

## 快速开始

要求：Node.js ≥ 18（脚本用其内置 fetch，零第三方依赖）、git。

克隆后运行一次（Linux / Windows 通用，见 [scripts/setup-env.mjs](scripts/setup-env.mjs)）：

```bash
npm run init
```

脚本会自动完成：

- 按当前平台（Windows / Linux × x64 / arm64）下载锁定版本的 Hugo 0.171.1 与 Dart Sass 1.99.0，解压到 `.environment/`；Hugo 下载后用官方 checksums.txt 做 SHA256 校验，Dart Sass 打印哈希供人工比对
- 下载优先走 Node 内置 fetch，失败自动回退 curl / wget（遵循 `http_proxy` / `https_proxy` 代理环境变量）
- 组件版本已正确时自动跳过；`npm run init -- --force` 强制重新下载

日常命令已封装为 npm scripts（通过 [scripts/run.mjs](scripts/run.mjs) 自动使用 `.environment` 锁定的工具链，无需手动设置 PATH）：

```powershell
npm run init                # 拉取/恢复 .environment 工具链（--force 强制重下）
npm run server              # 本地预览 http://localhost:1313
npm run server:proxy        # 容器/远程开发时经 code-server 代理预览（http://localhost:8080/absproxy/1313/）
npm run build               # 生产构建，输出 public/
npm run new -- posts/xx.md  # 新建文章
npm run deploy              # 本地构建验证 + git push（双推 Gitea 与 GitHub，触发 CI 发布）
```

## 写作

```powershell
npm run new -- posts/my-post.md
```

Front matter 常用字段见 [FixIt 文档](https://fixit.lruihao.cn/zh-cn/docs/content-management/front-matter/)。

## 部署架构

```mermaid
flowchart LR
    A[本地写作] -- 一次 git push --> B[Gitea 内网仓库<br/>源码事实源]
    A -- 同一次 push --> C[GitHub 公网]
    C --> D[GitHub Actions<br/>deploy.yml]
    D --> E[GitHub Pages<br/>国际访问]
    C -- 关联仓库自动构建 --> F[EdgeOne Pages<br/>国内 CDN]
```

- `origin` 挂载了双推送地址：一条 `git push origin main` 同时更新 Gitea（备份与事实源）和 GitHub（发布端）
- GitHub Pages：推送后由 `.github/workflows/deploy.yml` 自动构建发布
- EdgeOne Pages（腾讯云）：关联 GitHub 仓库自动构建，构建命令需含 Dart Sass 安装与 baseURL 覆盖，如 `npm i -g sass && hugo --minify --baseURL https://你的访问域名`

换机器克隆后需重新配置双推送地址（`.git/config` 不入库）：

```powershell
git remote set-url --add --push origin https://github.com/yznnnn/Blog.git
git remote set-url --add --push origin http://10.26.0.6:3000/personal/Blog.git
```

## 升级版本

- **主题**：整树替换后提交一次 commit，例如：

  ```bash
  git clone --depth 1 --branch <新tag> https://github.com/hugo-fixit/FixIt.git /tmp/FixIt-new
  rm -rf themes/FixIt && cp -a /tmp/FixIt-new themes/FixIt && rm -rf themes/FixIt/.git
  git add -A themes/FixIt && git commit -m "chore: bump FixIt to <新tag>"
  ```

  升级前注意阅读 [FixIt release notes](https://github.com/hugo-fixit/FixIt/releases) 中的破坏性变更
- **Hugo**：改 [scripts/setup-env.mjs](scripts/setup-env.mjs) 中的 `HUGO_VERSION`，然后 `npm run init -- --force`，并同步修改 `.github/workflows/deploy.yml` 中的 `hugo-version`
- **Dart Sass**：改 `SASS_VERSION` 后 `npm run init -- --force`（FixIt v1 要求 ≥ 1.99.0）

## 上线前待办

- [X] 修改站点标题与作者信息：`config/production/hugo.toml`、`config/production/params.toml`
- [X] GitHub 仓库 Pages → Source 选 `GitHub Actions`；首次 `git push origin main`（双推 Gitea + GitHub）
- [ ] EdgeOne Pages 关联 GitHub 仓库，验证含 Dart Sass 的构建命令
