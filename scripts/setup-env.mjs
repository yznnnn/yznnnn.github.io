#!/usr/bin/env node
/**
 * 跨平台环境初始化（Windows / Linux）：把 `.environment/` 工具链与主题子模块拉到本地。
 *
 * 用法：
 *   npm run init              # 已就绪的组件自动跳过
 *   npm run init -- --force   # 强制重新下载 Hugo 与 Dart Sass
 *
 * 行为：
 *   1. 按 environment.json 锁定的版本，按当前平台下载 Hugo 与 Dart Sass，解压到 .environment/
 *      （Hugo 下载后用官方 checksums.txt 做 SHA256 校验；Dart Sass 无官方校验文件，
 *       打印 SHA256 供人工比对）
 *   2. 若存在 .gitmodules，执行 git submodule update --init --recursive
 *      （FixIt 主题已整树入库，当前仓库无子模块，此步自动跳过）
 *   3. 把 environment.json 的 repos.publish（发布端）配置为独立 remote github（幂等，已符合时跳过）；
 *      origin 只保留克隆来源（Gitea 事实源），清除残留的双推 pushurl
 *
 * 版本单一事实源是仓库根目录的 environment.json（Hugo / Dart Sass / FixIt / node / 仓库地址）；
 * 本脚本同时把磁盘上的 FixIt 版本、package.json 的 node engines 与其交叉核对（不一致仅警告）。
 *
 * 仅依赖 Node.js ≥ 18 的内置能力（fetch / zlib），零第三方依赖。
 * 下载失败时自动回退到系统 curl / wget（遵循 http_proxy / https_proxy 代理环境变量）。
 * 直连 GitHub 常年不稳：支持镜像前缀（environment.json 的 githubMirror，临时覆盖用
 * 环境变量 BLOG_GH_MIRROR），下载形如 <镜像>/<原始URL>；fetch 与 curl/wget 均带
 * 停滞超时（30s 收不到数据即断开重试/兜底），避免弱网下无限挂起。
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync, inflateRawSync } from "node:zlib";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_DIR = path.join(ROOT, ".environment");

// ── 版本锁定：单一事实源 environment.json（升级时只改该文件，然后 npm run init -- --force）
const CFG = JSON.parse(readFileSync(path.join(ROOT, "environment.json"), "utf8"));
for (const key of ["hugo", "dartSass"]) {
  if (!CFG[key]) throw new Error(`environment.json 缺少 ${key}，无法确定锁定版本`);
}
const HUGO_VERSION = CFG.hugo;
const HUGO_EXTENDED = Boolean(CFG.hugoExtended);
const SASS_VERSION = CFG.dartSass;

// GitHub 镜像前缀：environment.json 的 githubMirror（无尾斜杠域名），环境变量 BLOG_GH_MIRROR 优先；
// 留空则直连。下载与 checksums 校验文件同走镜像。
const GH_MIRROR = String(process.env.BLOG_GH_MIRROR || CFG.githubMirror || "").replace(/\/+$/, "");
const withMirror = (url) => (GH_MIRROR ? `${GH_MIRROR}/${url}` : url);

const HUGO_RELEASE = withMirror(`https://github.com/gohugoio/hugo/releases/download/v${HUGO_VERSION}`);
const SASS_RELEASE = withMirror(`https://github.com/sass/dart-sass/releases/download/${SASS_VERSION}`);

const REPORT_STEP = 8 * 1024 * 1024; // 下载进度每 8 MiB 打一行
const RETRY_DELAYS_MS = [2000, 5000];
const STALL_TIMEOUT_MS = 30_000; // 连续 30s 无数据即视为链路停滞，断开重试（直连被黑洞/弱网场景不再无限等待）

const log = (...m) => console.log(...m);
const warn = (...m) => console.warn(...m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── 平台映射 ────────────────────────────────────────────────────────────────
function buildPlan() {
  const win = process.platform === "win32";
  const osName = { win32: "windows", linux: "linux", darwin: "darwin" }[process.platform];
  if (!osName) throw new Error(`不支持的操作系统：${process.platform}（本脚本支持 Windows / Linux）`);
  if (osName === "darwin") {
    throw new Error(
      `macOS 没有 tar.gz/zip 发布包，请手动安装：Hugo 用官方 .pkg（${HUGO_RELEASE}），Dart Sass 见 ${SASS_RELEASE}`,
    );
  }
  const goArch = { x64: "amd64", arm64: "arm64" }[process.arch];
  if (!goArch) throw new Error(`不支持的 CPU 架构：${process.arch}`);
  const sassArch = { amd64: "x64", arm64: "arm64" }[goArch];
  const ext = win ? "zip" : "tar.gz";
  return {
    win,
    osName,
    goArch,
    hugoAsset: `hugo_${HUGO_EXTENDED ? "hugo_extended_" : ""}${HUGO_VERSION}_${osName}-${goArch}.${ext}`,
    sassAsset: `dart-sass-${SASS_VERSION}-${osName}-${sassArch}.${ext}`,
    hugoBin: win ? "hugo.exe" : "hugo",
    sassBin: win ? "sass.bat" : "sass",
  };
}

// ── 下载与校验 ──────────────────────────────────────────────────────────────
function sha256File(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

async function downloadViaFetch(url, dest) {
  let lastErr;
  for (let attempt = 1; attempt <= RETRY_DELAYS_MS.length + 1; attempt++) {
    const ac = new AbortController();
    let stallTimer;
    const touch = () => {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(
        () => ac.abort(new Error(`${STALL_TIMEOUT_MS / 1000}s 未收到数据，判定链路停滞`)),
        STALL_TIMEOUT_MS,
      );
    };
    try {
      touch();
      const res = await fetch(url, { redirect: "follow", signal: ac.signal });
      if (!res.ok) {
        const noRetry = res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429;
        const err = new Error(`HTTP ${res.status} ${res.statusText}`);
        if (noRetry) err.noRetry = true;
        throw err;
      }
      const total = Number(res.headers.get("content-length") || 0);
      let seen = 0;
      let nextReport = 0;
      let lastDraw = 0;
      let barDrawn = false;
      const counter = new Transform({
        transform(chunk, _enc, cb) {
          touch(); // 每收到数据即重置停滞计时
          seen += chunk.length;
          if (isTTY) {
            if (Date.now() - lastDraw > 200) {
              lastDraw = Date.now();
              barDrawn = true;
              process.stderr.write(`\r${progressLine(seen, total)}\x1b[K`);
            }
          } else if (total >= REPORT_STEP && seen >= nextReport) {
            log(`  已下载 ${fmtMiB(seen)} / ${fmtMiB(total)}`);
            nextReport = seen + REPORT_STEP;
          }
          cb(null, chunk);
        },
      });
      try {
        await pipeline(Readable.fromWeb(res.body), counter, createWriteStream(dest));
      } finally {
        if (barDrawn) process.stderr.write(`\r${progressLine(seen, total)}\x1b[K\n`);
      }
      if (total && seen !== total) throw new Error(`下载不完整：${seen} / ${total} 字节`);
      return;
    } catch (e) {
      rmSync(dest, { force: true });
      lastErr = e;
      if (e?.noRetry || attempt > RETRY_DELAYS_MS.length) break;
      log(`  下载出错（${e.message}），${RETRY_DELAYS_MS[attempt - 1] / 1000}s 后重试`);
      await sleep(RETRY_DELAYS_MS[attempt - 1]);
    } finally {
      clearTimeout(stallTimer);
    }
  }
  throw lastErr;
}

// 找系统里的 curl / wget 作为兜底：Node fetch 对不稳定路由的容错不如 curl，
// 且 curl/wget 自会遵循 http_proxy / https_proxy 环境变量（Windows 自带 curl.exe）
function findFallbackDownloader() {
  const candidates = process.platform === "win32" ? ["curl.exe", "curl"] : ["curl", "wget"];
  for (const c of candidates) {
    const r = spawnSync(c, ["--version"], { timeout: 5000, windowsHide: true });
    if (r.status === 0) return c;
  }
  return null;
}

function downloadViaFallback(downloader, url, dest) {
  // curl/wget 同样带停滞保护：--speed-limit/--speed-time 与 --read-timeout 使低速/停滞链路及时报错退出
  const args =
    downloader === "wget"
      ? ["-q", "--tries=3", "--timeout=30", "--read-timeout=30", "-O", dest, url]
      : [
          "-fsSL",
          "--retry",
          "3",
          "--retry-delay",
          "2",
          "--connect-timeout",
          "15",
          "--speed-limit",
          "1024",
          "--speed-time",
          "30",
          "-o",
          dest,
          url,
        ];
  const r = spawnSync(downloader, args, { stdio: "inherit", timeout: 600_000, windowsHide: true });
  if (r.error) throw new Error(`${downloader} 无法执行：${r.error.message}`);
  if (r.status !== 0 || !existsSync(dest)) {
    rmSync(dest, { force: true });
    throw new Error(`${downloader} 下载失败（exit ${r.status ?? "signal"}）：${url}`);
  }
}

async function download(url, dest) {
  try {
    await downloadViaFetch(url, dest);
    return;
  } catch (e) {
    const fallback = findFallbackDownloader();
    if (!fallback) {
      throw new Error(`下载失败：${url}\n  fetch：${e.message}\n  系统中也没有 curl / wget 可兜底`);
    }
    log(`  fetch 失败（${e.message}），改用 ${fallback} 下载...`);
    downloadViaFallback(fallback, url, dest);
  }
}

async function fetchText(url) {
  // 复用 download()（含 fetch 重试与 curl/wget 兜底），落到临时文件再读取
  const work = mkdtempSync(path.join(tmpdir(), "blog-env-"));
  try {
    const file = path.join(work, "content");
    await download(url, file);
    return readFileSync(file, "utf8");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function verifyHugoChecksum(assetName, archiveSha) {
  let text;
  try {
    text = await fetchText(
      `${HUGO_RELEASE}/${HUGO_EXTENDED ? "hugo_extended_" : ""}hugo_${HUGO_VERSION}_checksums.txt`,
    );
  } catch (e) {
    warn(`  ⚠ 获取官方 checksums.txt 失败（${e.message}），跳过自动校验`);
    return;
  }
  const line = text.split(/\r?\n/).find((l) => l.trimEnd().endsWith(assetName));
  if (!line) {
    warn(`  ⚠ checksums.txt 中没有 ${assetName}，跳过自动校验`);
    return;
  }
  const expected = line.trim().split(/\s+/)[0].toLowerCase();
  if (expected !== archiveSha) {
    throw new Error(`SHA256 校验失败：期望 ${expected}，实际 ${archiveSha}`);
  }
  log("  ✓ 与官方 checksums.txt 一致");
}

const fmtMiB = (n) => `${(n / 1048576).toFixed(1)} MiB`;

// 进度条渲染：TTY 下用 \r 原地刷新，非 TTY（CI 日志）退化为按 REPORT_STEP 分行打印
const PROGRESS_WIDTH = 24;
const isTTY = Boolean(process.stderr.isTTY);
function progressLine(seen, total) {
  const part = `${fmtMiB(seen)}${total ? ` / ${fmtMiB(total)}` : ""}`;
  if (!total) return `  已下载 ${part}`;
  const ratio = Math.min(seen / total, 1);
  const filled = Math.round(ratio * PROGRESS_WIDTH);
  const bar = "█".repeat(filled) + "░".repeat(PROGRESS_WIDTH - filled);
  return `  [${bar}] ${part}（${Math.round(ratio * 100)}%）`;
}

// ── 归档解压（纯 Node 实现，避免依赖平台上的 tar / Expand-Archive）──────────
// 条目路径安全检查：拒绝绝对路径与越界（zip-slip）
function resolveInside(destDir, name) {
  if (name.startsWith("/") || /^[a-zA-Z]:[\\/]/.test(name)) {
    throw new Error(`归档条目为绝对路径，已拒绝：${name}`);
  }
  const target = path.resolve(destDir, name);
  if (target !== destDir && !target.startsWith(destDir + path.sep)) {
    throw new Error(`归档条目越界，已拒绝：${name}`);
  }
  return target;
}

function writeEntry(destDir, name, data, mode) {
  name = name.replaceAll("\\", "/");
  if (name.endsWith("/")) {
    mkdirSync(resolveInside(destDir, name), { recursive: true });
    return false;
  }
  const target = resolveInside(destDir, name);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, data);
  // POSIX 权限：归档里有执行位的置 755，否则 644（Windows 无需处理）
  if (process.platform !== "win32") chmodSync(target, mode & 0o111 ? 0o755 : 0o644);
  return true;
}

// zip：解析中央目录 → 逐条目读本地文件头 → stored / deflate 解压
export function extractZip(zipPath, destDir) {
  const buf = readFileSync(zipPath);
  mkdirSync(destDir, { recursive: true });
  const files = [];

  // 定位 End of Central Directory（尾部注释最长 64KiB，从末尾向前找签名）
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("无效的 ZIP：找不到中央目录结尾标记");
  const entriesTotal = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  if (cdOffset === 0xffffffff || cdSize === 0xffffffff || entriesTotal === 0xffff) {
    throw new Error("不支持 ZIP64 格式的归档");
  }
  if (cdOffset + cdSize > eocd) throw new Error("无效的 ZIP：中央目录位置异常");

  let p = cdOffset;
  for (let n = 0; n < entriesTotal; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) {
      throw new Error("无效的 ZIP：中央目录项损坏");
    }
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const uncompSize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const attrs = buf.readUInt32LE(p + 38);
    const localOff = buf.readUInt32LE(p + 42);
    if (compSize === 0xffffffff || uncompSize === 0xffffffff || localOff === 0xffffffff) {
      throw new Error(`不支持 ZIP64 条目：${buf.toString("latin1", p + 46, p + 46 + nameLen)}`);
    }
    const name = buf.toString(flags & 0x0800 ? "utf8" : "latin1", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;

    // 数据起点要看“本地”文件头里的名字/扩展区长度
    if (buf.readUInt32LE(localOff) !== 0x04034b50) {
      throw new Error(`无效的 ZIP：本地文件头损坏（${name}）`);
    }
    const dataStart = localOff + 30 + buf.readUInt16LE(localOff + 26) + buf.readUInt16LE(localOff + 28);
    const comp = buf.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 0) data = comp;
    else if (method === 8) data = inflateRawSync(comp);
    else throw new Error(`不支持的 ZIP 压缩方法 ${method}（${name}）`);
    if (uncompSize > 0 && data.length !== uncompSize) {
      throw new Error(`解压后大小不符（${name}）：${data.length} != ${uncompSize}`);
    }
    if (writeEntry(destDir, name, data, (attrs >>> 16) & 0o7777)) files.push(name);
  }
  return files;
}

// tar.gz：整体 gunzip 后按 512 字节块解析，支持 ustar 前缀 / GNU 长名 / PAX 扩展头
export function extractTarGz(tarGzPath, destDir) {
  const raw = gunzipSync(readFileSync(tarGzPath));
  mkdirSync(destDir, { recursive: true });
  const files = [];

  const octal = (h, offset, len) => {
    const s = h.toString("latin1", offset, offset + len).replace(/[\0 ]+$/, "").trim();
    if (s.startsWith("\x80")) throw new Error("不支持 base-256 编码的 tar 字段");
    const v = parseInt(s, 8);
    return Number.isFinite(v) ? v : 0;
  };
  const cstr = (buf) => buf.toString("utf8").split("\0")[0];
  const entryName = (h) => {
    // POSIX ustar（magic "ustar\0"）才用 prefix 字段；GNU 的 magic 是 "ustar  \0"
    let name = cstr(h.subarray(0, 100));
    if (h[257] === 0x75 && h[261] === 0x72 && h[262] === 0x00) {
      const prefix = cstr(h.subarray(345, 500));
      if (prefix) name = `${prefix}/${name}`;
    }
    return name;
  };
  // PAX 扩展头记录格式："len key=value\n"，len 含自身
  const paxPath = (data) => {
    let out;
    for (let s = 0; s < data.length; ) {
      let sp = s;
      while (sp < data.length && data[sp] !== 0x20) sp++;
      const len = parseInt(data.toString("latin1", s, sp), 10);
      if (!Number.isFinite(len) || len <= 0) break;
      const record = data.toString("utf8", s, s + len);
      const kv = record.slice(record.indexOf(" ") + 1).replace(/\n$/, "");
      const eq = kv.indexOf("=");
      if (eq > 0 && kv.slice(0, eq) === "path") out = kv.slice(eq + 1);
      s += len;
    }
    return out;
  };

  let pendingName = null; // 由 GNU 'L' / PAX 'x' 头给出的下一条目路径
  let off = 0;
  while (off + 512 <= raw.length) {
    const header = raw.subarray(off, off + 512);
    if (header.every((b) => b === 0)) break; // 归档结束
    const size = octal(header, 124, 12);
    if (off + 512 + size > raw.length) throw new Error("无效的 tar：内容被截断或损坏");
    const typeflag = String.fromCharCode(header[156] || 0x30);
    const mode = octal(header, 100, 8);
    const data = raw.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;

    if (typeflag === "L") {
      pendingName = cstr(data); // GNU 长文件名
      continue;
    }
    if (typeflag === "K") continue; // GNU 长链接名：本仓库用不到
    if (typeflag === "x" || typeflag === "X") {
      const p = paxPath(data); // PAX 扩展头
      if (p) pendingName = p;
      continue;
    }
    if (typeflag === "g") continue; // 全局 PAX 头
    const name = pendingName ?? entryName(header);
    pendingName = null;

    if (typeflag === "5") {
      mkdirSync(resolveInside(destDir, name), { recursive: true });
      continue;
    }
    if (typeflag === "2") {
      const target = resolveInside(destDir, name);
      mkdirSync(path.dirname(target), { recursive: true });
      if (process.platform === "win32") {
        warn(`  ⚠ Windows 下跳过符号链接：${name}`);
      } else {
        rmSync(target, { force: true });
        symlinkSync(cstr(data), target);
      }
      continue;
    }
    if (typeflag !== "0" && typeflag !== "\x00" && typeflag !== "7") {
      warn(`  ⚠ 跳过不支持的 tar 条目（类型 ${JSON.stringify(typeflag)}）：${name}`);
      continue;
    }
    if (writeEntry(destDir, name, data, mode)) files.push(name);
  }
  return files;
}

const extractArchive = (archive, destDir) =>
  archive.endsWith(".zip") ? extractZip(archive, destDir) : extractTarGz(archive, destDir);

// ── 安装到 .environment/ ────────────────────────────────────────────────────
function listTop(dir) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

function copyRecursive(src, dest, win) {
  mkdirSync(dest, { recursive: true });
  for (const e of readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dest, e.name);
    if (e.isDirectory()) copyRecursive(s, d, win);
    else if (e.isFile()) {
      copyFileSync(s, d);
      if (!win) chmodSync(d, statSync(s).mode & 0o7777);
    } else warn(`  ⚠ 跳过非常规文件：${e.name}`);
  }
}

function installHugo(extractDir, plan) {
  const src = path.join(extractDir, plan.hugoBin);
  if (!existsSync(src)) {
    throw new Error(`Hugo 解压结果中未找到 ${plan.hugoBin}（顶层内容：${listTop(extractDir).join("、") || "空"}）`);
  }
  copyFileSync(src, path.join(ENV_DIR, plan.hugoBin));
  if (!plan.win) chmodSync(path.join(ENV_DIR, plan.hugoBin), 0o755);
}

function installSass(extractDir, plan) {
  // 发布包内有一层 dart-sass/ 目录；压平复制到 .environment/。
  // sass 启动脚本（sh / .bat）按自身位置相对引用 src/dart 与 snapshot，压平后布局不变。
  const nested = path.join(extractDir, "dart-sass");
  const src = existsSync(nested) && statSync(nested).isDirectory() ? nested : extractDir;
  copyRecursive(src, ENV_DIR, plan.win);
  if (!plan.win) {
    for (const rel of ["sass", "src/dart"]) {
      const p = path.join(ENV_DIR, rel);
      if (existsSync(p)) chmodSync(p, 0o755);
    }
  }
}

// ── 就绪检查（按锁定版本核对，不匹配则重新下载）────────────────────────────
function toolVersion(binPath, args, shell) {
  const r = spawnSync(shell ? `"${binPath}"` : binPath, args, {
    encoding: "utf8",
    shell,
    timeout: 60_000,
    windowsHide: true,
  });
  if (r.status !== 0) return null;
  return String(r.stdout ?? "").trim() || null;
}

function isHugoReady(plan) {
  const bin = path.join(ENV_DIR, plan.hugoBin);
  if (!existsSync(bin)) return { ok: false, detail: "未安装" };
  const v = toolVersion(bin, ["version"], false);
  if (!v) return { ok: false, detail: "存在但无法运行" };
  return v.includes(HUGO_VERSION) ? { ok: true, version: v } : { ok: false, detail: `版本不符（${v}）` };
}

function isSassReady(plan) {
  const bin = path.join(ENV_DIR, plan.sassBin);
  if (!existsSync(bin)) return { ok: false, detail: "未安装" };
  const v = toolVersion(bin, ["--version"], plan.win);
  if (!v) return { ok: false, detail: "存在但无法运行" };
  return v.includes(SASS_VERSION) ? { ok: true, version: v } : { ok: false, detail: `版本不符（${v}）` };
}

// ── 组件拉取 ────────────────────────────────────────────────────────────────
async function pullComponent({ asset, baseUrl, verify, install }) {
  const work = mkdtempSync(path.join(tmpdir(), "blog-env-"));
  try {
    const archive = path.join(work, asset);
    const t0 = Date.now();
    log(`  下载 ${baseUrl}/${asset}`);
    await download(`${baseUrl}/${asset}`, archive);
    const sha = sha256File(archive);
    log(`  SHA256 ${sha}`);
    if (verify) await verify(asset, sha);
    const extractDir = path.join(work, "extract");
    extractArchive(archive, extractDir);
    install(extractDir);
    log(`  完成（耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s）`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function updateSubmodules() {
  if (!existsSync(path.join(ROOT, ".gitmodules"))) {
    log("  无 .gitmodules（主题已随仓库分发），跳过");
    return;
  }
  if (!existsSync(path.join(ROOT, ".git"))) {
    warn("  ⚠ 未找到 .git，跳过子模块拉取（请先 git clone 本仓库）");
    return;
  }
  log("  git submodule update --init --recursive");
  const r = spawnSync("git", ["submodule", "update", "--init", "--recursive"], {
    stdio: "inherit",
    cwd: ROOT,
  });
  if (r.error) throw new Error(`无法运行 git：${r.error.message}`);
  if (r.status !== 0) throw new Error(`git submodule 更新失败（exit ${r.status ?? "signal"}）`);
}

// ── environment.json 与仓库现状的交叉校验（不一致仅警告，不阻断初始化）──────
function checkThemeVersion() {
  if (!CFG.fixitTheme) return;
  const pkgFile = path.join(ROOT, "themes", "FixIt", "package.json");
  if (!existsSync(pkgFile)) {
    warn("  ⚠ 未找到 themes/FixIt/package.json，跳过主题版本核对");
    return;
  }
  const actual = String(JSON.parse(readFileSync(pkgFile, "utf8")).version ?? "");
  const expect = String(CFG.fixitTheme).replace(/^v/, "");
  if (actual && actual !== expect) {
    warn(`  ⚠ 主题版本不一致：themes/FixIt 实际 ${actual}，environment.json 记录 ${CFG.fixitTheme}，请对齐其一`);
  } else {
    log(`  ✓ FixIt 主题版本一致（${CFG.fixitTheme}）`);
  }
}

function checkNodeEngine() {
  if (!CFG.node) return;
  const pkgFile = path.join(ROOT, "package.json");
  if (!existsSync(pkgFile)) return;
  const declared = JSON.parse(readFileSync(pkgFile, "utf8"))?.engines?.node;
  if (declared !== CFG.node) {
    warn(`  ⚠ node 版本要求不一致：package.json engines=${declared ?? "未设置"}，environment.json=${CFG.node}，请对齐`);
  } else {
    log(`  ✓ node 版本要求一致（${CFG.node}）`);
  }
}

// ── 仓库远程地址：origin 保持克隆来源（Gitea 事实源，不配双推），
//    repos.publish 配置为独立发布 remote github（幂等；发布用 npm run deploy）──
export function applyRemotes() {
  const publish = CFG.repos?.publish;
  if (!publish) {
    log("  environment.json 未配置 repos.publish，跳过");
    return;
  }
  if (!existsSync(path.join(ROOT, ".git"))) {
    warn("  ⚠ 未找到 .git，跳过远程配置");
    return;
  }
  const git = (...args) => spawnSync("git", args, { cwd: ROOT, encoding: "utf8", windowsHide: true });
  const out = (r) => String(r.stdout ?? "").trim();
  const fail = (r, what) => {
    if (r.status !== 0) throw new Error(`${what} 失败（exit ${r.status ?? "signal"}）：${String(r.stderr ?? "").trim()}`);
  };
  if (git("remote", "get-url", "origin").status !== 0) {
    warn("  ⚠ 未找到 origin 远端，跳过（请先 git clone 本仓库，或 git remote add origin <自建 Gitea 地址>）");
    return;
  }

  const fetchUrl = out(git("remote", "get-url", "origin"));

  // origin 只保留克隆来源（事实源）：残留双推 pushurl 会把发布端混进日常推送，清除
  const curPush = out(git("config", "--get-all", "remote.origin.pushurl")).split("\n").filter(Boolean);
  for (const u of curPush) {
    fail(git("remote", "set-url", "--delete", "--push", "origin", u), `移除 origin 残留 push 地址 ${u}`);
  }
  if (curPush.length) {
    log(`  已移除 origin 的 ${curPush.length} 条 push 地址，日常推送只走克隆来源（${fetchUrl}）`);
  }

  // 发布端：独立 remote github，与 origin 分开，发布（npm run deploy）才推；
  // 已存在则不动，允许手动改成 SSH 等地址
  if (fetchUrl === publish) {
    warn("  ⚠ origin 即发布端（从 GitHub 克隆），跳过创建 github remote；此时发布用 git push origin main");
    warn("  （如需恢复 Gitea 事实源：git remote set-url origin <自建 Gitea 地址> 后重跑 npm run init）");
    return;
  }
  const gh = git("remote", "get-url", "github");
  if (gh.status !== 0) {
    fail(git("remote", "add", "github", publish), `创建发布 remote github → ${publish}`);
    log(`  已创建发布 remote：github → ${publish}`);
  } else if (out(gh) !== publish) {
    warn(`  ⚠ github remote 指向 ${out(gh)}，与 environment.json.repos.publish（${publish}）不一致，保持不动（对齐：git remote set-url github ${publish}）`);
  } else {
    log(`  发布 remote 已符合配置，跳过（github → ${publish}）`);
  }
}

// ── 主流程 ──────────────────────────────────────────────────────────────────
async function main() {
  if (typeof fetch !== "function") {
    throw new Error(`需要 Node.js ≥ 18（内置 fetch）；当前 ${process.version}`);
  }
  const force = process.argv.slice(2).includes("--force");
  const plan = buildPlan();
  mkdirSync(ENV_DIR, { recursive: true });
  log(`环境初始化：${plan.osName}-${plan.goArch} → ${ENV_DIR}`);
  if (GH_MIRROR) log(`GitHub 下载镜像：${GH_MIRROR}（临时直连/换镜像：设环境变量 BLOG_GH_MIRROR）`);

  log("交叉校验：FixIt 主题版本 / node 版本要求");
  checkThemeVersion();
  checkNodeEngine();

  log(`[1/4] Hugo v${HUGO_VERSION}（${HUGO_EXTENDED ? "extended" : "标准版"}，与 CI 一致）`);
  const hugo = isHugoReady(plan);
  if (hugo.ok && !force) {
    log(`  已就绪，跳过（${hugo.version}）`);
  } else {
    log(`  ${force ? "--force，重新下载" : hugo.detail + "，重新下载"}`);
    await pullComponent({
      asset: plan.hugoAsset,
      baseUrl: HUGO_RELEASE,
      verify: verifyHugoChecksum,
      install: (d) => installHugo(d, plan),
    });
  }

  log(`[2/4] Dart Sass v${SASS_VERSION}`);
  const sass = isSassReady(plan);
  if (sass.ok && !force) {
    log(`  已就绪，跳过（${sass.version}）`);
  } else {
    log(`  ${force ? "--force，重新下载" : sass.detail + "，重新下载"}`);
    await pullComponent({
      asset: plan.sassAsset,
      baseUrl: SASS_RELEASE,
      verify: null, // dart-sass 发布不带校验文件，SHA256 已打印供人工比对
      install: (d) => installSass(d, plan),
    });
  }

  log("[3/4] 主题子模块（存在 .gitmodules 时拉取）");
  updateSubmodules();

  log("[4/4] 仓库远程地址（origin=事实源不配双推；repos.publish → 独立 remote github，幂等）");
  applyRemotes();

  const hugoV = toolVersion(path.join(ENV_DIR, plan.hugoBin), ["version"], false)?.split("\n")[0] ?? "未知";
  const sassV = toolVersion(path.join(ENV_DIR, plan.sassBin), ["--version"], plan.win) ?? "未知";
  log(`环境就绪：${hugoV} ｜ sass ${sassV}`);
  log("日常命令：npm run server ／ npm run build ／ npm run new -- posts/xx.md");
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  main().catch((e) => {
    console.error(`环境初始化失败：${(e && e.stack) || e}`);
    process.exit(1);
  });
}
