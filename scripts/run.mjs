#!/usr/bin/env node
/**
 * 以锁定的 .environment 工具链运行命令（hugo / sass 等）。
 * 用法：node scripts/run.mjs <命令> [参数...]
 * 例如：node scripts/run.mjs hugo server -D
 *
 * 稳定性增强（2026-12-10，针对 dart-sass embedded 通信挂死问题）：
 * 1. 启动前与退出后清扫孤儿残留：父进程已死、且命令行属于本仓库 .environment 的 hugo/dart 进程，
 *    会被静默强杀（healthy 的 dev server 进程树父链完整，不受影响）；
 * 2. Ctrl+C 时对子进程树 taskkill /T /F 整树强杀，避免 Windows 下 Ctrl+C 留下孤儿 dart.exe；
 * 3. 输出看门狗：运行中持续 WATCHDOG_SECS 秒无任何输出，判定为 embedded IPC 挂死，
 *    强杀进程树并自动重试一次（仅重试一次，避免无限循环）；
 *    hugo server 场景下启动完成即解除武装，仅在重建期间临时武装，防止误杀空闲 server。
 *    看门狗秒数可用环境变量 RUN_WATCHDOG_SECS 覆盖（默认 30）。
 */
import { spawn, execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
if (argv.length === 0) {
  console.error("用法：node scripts/run.mjs <命令> [参数...]");
  process.exit(1);
}

// 将 .environment 置于 PATH 最前，确保 hugo.exe 与 sass.bat 均为锁定版本
const binDir = path.resolve(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".environment"));
const env = {
  ...process.env,
  PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}`,
};

const WATCHDOG_SECS = Number(process.env.RUN_WATCHDOG_SECS) || 30;
const isServer = argv[0] === "hugo" && argv.slice(1).includes("server");

// ---- 进程清扫：父进程已死且属于本仓库工具链的 hugo/dart 孤儿 ----
function sweepStrays(when) {
  try {
    const ps = `
$procs = Get-CimInstance Win32_Process -Filter "Name='hugo.exe' OR Name='dart.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${binDir.replaceAll("'", "''")}') };
$alive = @{};
Get-Process | ForEach-Object { $alive[$_.Id] = $true };
$strays = @($procs | Where-Object { -not $alive.ContainsKey([int]$_.ParentProcessId) });
foreach ($p in $strays) { taskkill /F /PID $p.ProcessId 2>$null | Out-Null };
if ($strays.Count -gt 0) {
  "STRAYS:" + (($strays | ForEach-Object { "$($_.Name)#$($_.ProcessId)" }) -join ", ")
}`;
    const out = execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", ps], {
      encoding: "utf8",
      timeout: 15000,
      windowsHide: true,
    });
    const line = out.split(/\r?\n/).find((l) => l.startsWith("STRAYS:"));
    if (line) console.error(`[run.mjs] ${when}清扫孤儿残留进程: ${line.slice(8)}`);
  } catch {
    // 清扫失败不阻塞主流程
  }
}

function killTree(pid) {
  if (!pid) return;
  try {
    execFileSync("taskkill", ["/T", "/F", "/PID", String(pid)], { stdio: "ignore", windowsHide: true });
  } catch {
    // 进程可能已自行退出
  }
}

// ---- 看门狗 + 重试 ----
let lastOutput = Date.now();
let armed = true; // 看门狗是否武装
let serverStarted = false; // hugo server 是否已打印 Web Server is available
let retried = false;
let current = null; // { child, timer }
const WATCHDOG_MARKERS = { ready: /Web Server is available/i, change: /Change detected/i };

/** 逐行处理输出，维护 server 场景的武装状态，并透传到真实 stdout/stderr */
function handleLine(line, isStderr) {
  if (isServer) {
    if (WATCHDOG_MARKERS.ready.test(line)) {
      serverStarted = true;
      armed = false; // 启动完成，解除武装，空闲 server 不受看门狗影响
    } else if (serverStarted && WATCHDOG_MARKERS.change.test(line)) {
      armed = true; // 进入重建，临时武装
    } else if (armed && serverStarted && line.trim()) {
      armed = false; // 重建期间出现后续输出（如 Rebuilt in ...），视为完成
    }
  }
  (isStderr ? process.stderr : process.stdout).write(line + "\n");
}

function pump(stream, isStderr) {
  let carry = "";
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    lastOutput = Date.now();
    const text = carry + chunk;
    const lines = text.split(/\r?\n/);
    carry = lines.pop(); // 末段可能是不完整行，留待下个 chunk
    for (const line of lines) handleLine(line, isStderr);
  });
  stream.on("end", () => {
    if (carry) handleLine(carry, isStderr);
  });
}

function startAttempt() {
  const child = spawn(argv[0], argv.slice(1), {
    stdio: ["inherit", "pipe", "pipe"],
    env,
    // Windows 下需要 shell 以解析 .bat（sass.bat）；.exe 同样可正常运行
    shell: process.platform === "win32",
  });
  lastOutput = Date.now();
  armed = true;
  current = { child };

  pump(child.stdout, false);
  pump(child.stderr, true);

  const timer = setInterval(() => {
    if (!armed || Date.now() - lastOutput < WATCHDOG_SECS * 1000) return;
    killTree(child.pid); // 卡死判定成立：强杀整树（cmd → hugo → dart）
    if (!retried) {
      retried = true;
      console.error(`[run.mjs] 检测到进程 ${WATCHDOG_SECS}s 无输出（疑似 dart-sass embedded 挂死），已强杀进程树并自动重试`);
      startAttempt();
    } else {
      clearInterval(timer);
      console.error("[run.mjs] 重试后仍无输出，放弃。请手动检查：Get-Process hugo, dart");
      process.exitCode = 1; // 不用 process.exit，避免截断缓冲中的输出；由子进程 exit 事件收尾
    }
  }, 2000);

  child.on("exit", (code, signal) => {
    clearInterval(timer);
    current = null;
    sweepStrays("退出后"); // 兜底：命令退出后清扫可能遗留的孤儿
    if (signal) process.kill(process.pid, signal);
    else process.exitCode = code ?? 1;
  });
}

// Ctrl+C / 关闭窗口时整树强杀，避免孤儿 dart.exe；由子进程 exit 事件收尾
function onInterrupt() {
  if (current) killTree(current.child.pid);
  process.exitCode = 130;
}
process.on("SIGINT", onInterrupt);
process.on("SIGBREAK", onInterrupt);

sweepStrays("启动前");
startAttempt();
