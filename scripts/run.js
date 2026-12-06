#!/usr/bin/env node
/**
 * 以锁定的 .environment 工具链运行命令（hugo / sass 等）。
 * 用法：node scripts/run.js <命令> [参数...]
 * 例如：node scripts/run.js hugo server -D
 */
const { spawn } = require("node:child_process");
const path = require("node:path");

const argv = process.argv.slice(2);
if (argv.length === 0) {
  console.error("用法：node scripts/run.js <命令> [参数...]");
  process.exit(1);
}

// 将 .environment 置于 PATH 最前，确保 hugo.exe 与 sass.bat 均为锁定版本
const binDir = path.join(__dirname, "..", ".environment");
const env = {
  ...process.env,
  PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}`,
};

const child = spawn(argv[0], argv.slice(1), {
  stdio: "inherit",
  env,
  // Windows 下需要 shell 以解析 .bat（sass.bat）；.exe 同样可正常运行
  shell: process.platform === "win32",
});

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});
