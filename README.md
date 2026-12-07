# Blog

基于 [Hugo](https://gohugo.io/) + [FixIt](https://github.com/hugo-fixit/FixIt) 主题的个人博客。全链路版本锁定，构建可复现。

## 版本锁定

组件版本与仓库地址统一记录在根目录 [environment.json](environment.json)，**升级只改这一个文件**：本地工具链由 `npm run init` 按它下载并校验，CI（[deploy.yml](.github/workflows/deploy.yml)）用 `jq` 读取同一文件，两边自动保持一致。

| 组件            | environment.json 键      | 消费方                                                          |
| --------------- | ------------------------ | --------------------------------------------------------------- |
| Hugo            | `hugo` / `hugoExtended`  | `npm run init` 下载校验；CI `peaceiris/actions-hugo`             |
| Dart Sass       | `dartSass`               | 同上；CI `dart-sass-gha` 亦读取该文件（不再用 latest）           |
| FixIt 主题      | `fixitTheme`             | 整树入库 `themes/FixIt`；init 核对磁盘版本与记录一致             |
| Node.js         | `node`                   | package.json `engines` 与其保持一致（init 交叉核对）             |
| 仓库 / 发布地址 | `repos.publish`          | init 幂等配置独立发布 remote `github`；origin 保持克隆来源（Gitea 事实源），不配双推 |

## 目录结构

```text
├── .environment/          # 本地工具链（gitignore，不入库）
├── .github/workflows/     # GitHub Pages 自动部署
├── environment.json       # 组件版本与仓库地址的单一事实源（init / CI 共用）
├── assets/                # 自定义样式（assets/scss/custom.scss）与脚本
├── archetypes/            # 新建文章的模板
├── config/
│   ├── _default/          # 基础配置（hugo/params/markup/menus...）
│   ├── development/       # 开发环境覆盖
│   └── production/        # 生产环境覆盖（站点标题、作者信息在此修改）
├── content/
│   ├── authors/           # 作者归档页
│   └── posts/             # 博文
└── themes/FixIt/          # 主题整树入库，勿手动修改（版本见 environment.json）
```

## 快速开始

要求：Node.js ≥ 18（脚本用其内置 fetch，零第三方依赖）、git。

克隆后运行一次（Linux / Windows 通用，见 [scripts/setup-env.mjs](scripts/setup-env.mjs)）：

```bash
npm run init
```

脚本会自动完成：

- 按 [environment.json](environment.json) 锁定的版本，下载当前平台（Windows / Linux × x64 / arm64）的 Hugo 与 Dart Sass 到 `.environment/`；Hugo 下载后用官方 checksums.txt 做 SHA256 校验，Dart Sass 打印哈希供人工比对
- 下载优先走 Node 内置 fetch，失败自动回退 curl / wget（遵循 `http_proxy` / `https_proxy` 代理环境变量）
- 交叉核对 themes/FixIt 实际版本与 environment.json 记录、package.json 的 node 要求（不一致仅警告）
- 按 [environment.json](environment.json) 的 `repos.publish` 幂等配置独立发布 remote `github`（已存在则不动）；origin 只保留克隆来源（事实源），残留双推 pushurl 会被清除
- 组件版本已正确时自动跳过下载；`npm run init -- --force` 强制重新下载

日常命令已封装为 npm scripts（通过 [scripts/run.mjs](scripts/run.mjs) 自动使用 `.environment` 锁定的工具链，无需手动设置 PATH）：

```powershell
npm run init                # 拉取/恢复 .environment 工具链 + 配置 github 发布 remote（--force 强制重下）
npm run server              # 本地预览 http://localhost:1313
npm run server:proxy        # 容器/远程开发时经 code-server 代理预览（http://localhost:8080/absproxy/1313/）
npm run build               # 生产构建，输出 public/
npm run new -- posts/xx.md  # 新建文章
npm run deploy              # 本地构建验证 + 推 Gitea（备份）+ 推 GitHub 发布（触发 CI）
```

## 写作

```powershell
npm run new -- posts/my-post.md
```

Front matter 常用字段见 [FixIt 文档](https://fixit.lruihao.cn/zh-cn/docs/content-management/front-matter/)。

## 部署架构

```mermaid
flowchart LR
    A[本地写作] -- 日常 git pull / push --> B[Gitea 内网仓库<br/>源码事实源]
    A -- npm run deploy --> C[GitHub 公网<br/>发布端]
    C --> D[GitHub Actions<br/>deploy.yml]
    D --> E[GitHub Pages<br/>国际访问]
    C -- 关联仓库自动构建 --> F[EdgeOne Pages<br/>国内 CDN]
```

- `origin` 即 Gitea（事实源）：日常 `git pull` / `git push` 只与它交互
- `npm run deploy` = 本地构建验证 → 推 `origin`（发布内容先落事实源）→ 推独立 remote `github`（触发 CI）
- GitHub Pages：推送后由 `.github/workflows/deploy.yml` 自动构建发布
- EdgeOne Pages（腾讯云）：关联 GitHub 仓库自动构建，构建命令需含 Dart Sass 安装与 baseURL 覆盖，如 `npm i -g sass && hugo --minify --baseURL https://你的访问域名`

换机器克隆后无需手动配置发布 remote：Gitea 经 VNT 虚拟局域网可达，加入组网后直接从 Gitea 克隆，`npm run init` 会把 [environment.json](environment.json) 的 `repos.publish`（GitHub 发布端）配置成独立 remote `github`（幂等，已符合时跳过）；`.git/config` 不入库，每次克隆后跑一次 init 即可。若临时从 GitHub 克隆（origin 即发布端），init 会跳过创建并提示。

## 升级版本

- **Hugo / Dart Sass**：改 [environment.json](environment.json) 中对应版本号，然后 `npm run init -- --force` 重新下载（Hugo 经官方 checksums.txt 校验）；CI 读取同一文件自动跟随，无需改 workflow（FixIt v1 要求 Dart Sass ≥ 1.99.0）
- **主题**：整树替换后提交一次 commit，并把 environment.json 的 `fixitTheme` 改为新 tag，例如：

  ```bash
  git clone --depth 1 --branch <新tag> https://github.com/hugo-fixit/FixIt.git /tmp/FixIt-new
  rm -rf themes/FixIt && cp -a /tmp/FixIt-new themes/FixIt && rm -rf themes/FixIt/.git
  # 同步修改 environment.json 的 fixitTheme
  git add -A themes/FixIt environment.json && git commit -m "chore: bump FixIt to <新tag>"
  ```

  升级前注意阅读 [FixIt release notes](https://github.com/hugo-fixit/FixIt/releases) 中的破坏性变更

## 上线前待办

- [X] 修改站点标题与作者信息：`config/production/hugo.toml`、`config/production/params.toml`
- [X] GitHub 仓库 Pages → Source 选 `GitHub Actions`；首次发布 `npm run deploy`
- [ ] EdgeOne Pages 关联 GitHub 仓库，验证含 Dart Sass 的构建命令
