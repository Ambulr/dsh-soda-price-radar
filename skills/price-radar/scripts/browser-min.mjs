// browser-min.mjs —— 京东查价脚本用的最小 Edge 遥控层。
// 从 项目/已成型/browser/lib/browser.mjs 剥出来的：只留 launchEdge / connect / killEdge，
// 去掉抖音那半截（SHOTS、withPage 的 douyin.com 跳转），并把本机路径换成环境变量，
// 这样整个 skill 包可以独立安装、给别人用。
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const PORT = process.env.JD_CDP_PORT || '9222';
export const CDP = `http://127.0.0.1:${PORT}`;

// Edge 的 user-data-dir（登录态就存在这里）。
// 默认 ~/.jd-profile；本机自用可以让它指向和抖音共用的 profile。
export const PROFILE = process.env.JD_PROFILE || path.join(os.homedir(), '.jd-profile');

const EDGE_CANDIDATES = [
  process.env.JD_EDGE_PATH,
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Microsoft\\Edge\\Application\\msedge.exe'),
].filter(Boolean);

export function findEdge() {
  for (const p of EDGE_CANDIDATES) if (p && fs.existsSync(p)) return p;
  return null;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function cdpAlive() {
  try {
    const r = await fetch(CDP + '/json/version', { signal: AbortSignal.timeout(2500) });
    return r.ok;
  } catch { return false; }
}

// 京东全流程必须有头：搜索页在 headless 下不渲染商品列表。
export async function launchEdge() {
  if (await cdpAlive()) return { launched: false, reason: 'CDP 已在运行' };
  const exe = findEdge();
  if (!exe) throw new Error('找不到 msedge.exe，设 JD_EDGE_PATH 指向它');
  fs.mkdirSync(PROFILE, { recursive: true });
  const args = [
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    '--user-data-dir=' + PROFILE,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=msEdgeFirstRunExperience',
    '--disable-blink-features=AutomationControlled',
    '--mute-audio',
    '--start-maximized',
    'about:blank',
  ];
  const child = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    if (await cdpAlive()) return { launched: true, pid: child.pid, exe };
  }
  throw new Error('Edge 启动后 20 秒内 CDP 未就绪');
}

export async function connect() {
  return await chromium.connectOverCDP(CDP, { timeout: 15000 });
}

// 真关掉自动化 Edge。playwright 的 browser.close() 对 CDP 连接只断连接、不杀进程。
// 只杀命令行带 remote-debugging-port 的 msedge，不碰日常 Edge。
export function killEdge() {
  try {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-ExecutionPolicy', 'Bypass',
        '-Command',
        "Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | " +
          "Where-Object { $_.CommandLine -match 'remote-debugging-port=" + PORT + "' } | " +
          'ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }',
      ],
      { stdio: 'ignore', timeout: 15000 }
    );
  } catch {}
}

// 复用已有的京东页，没有就开一个。
// ⚠️ 不能用 url.includes('jd.com')：慢慢买的 URL 形如
//   tool.manmanbuy.com/HistoryLowest.aspx?url=https://item.jd.com/xxx
// 会被误判成京东页（2026-12-06 实际踩到，jd-reviews 因此读到慢慢买的文本）。
export function isJdPage(p) {
  try {
    return /(^|\.)jd\.com$/.test(new URL(p.url() || '').hostname);
  } catch {
    return false;
  }
}

export function isItemPage(p) {
  try {
    return new URL(p.url() || '').hostname === 'item.jd.com';
  } catch {
    return false;
  }
}

export async function findOrOpenPage(browser, url = 'about:blank', accept = isJdPage) {
  const ctx = browser.contexts()[0];
  const pages = ctx.pages();
  const found = pages.find(accept);
  if (found) return found;
  const blank = pages.find((p) => (p.url() || '') === 'about:blank');
  if (blank) {
    if (url !== 'about:blank') await blank.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
    return blank;
  }
  const page = await ctx.newPage();
  if (url !== 'about:blank') await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  return page;
}

// 脚本输出（截图 / JSON）放临时目录，别往包目录里写。
export function outDir() {
  const d = process.env.JD_OUT || path.join(os.tmpdir(), 'price-radar');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

// 风控检测：京东跳 risk_handler、淘宝弹「访问异常」时抛错，别继续瞎跑
export async function assertNotBlocked(page) {
  const url = page.url() || '';
  if (/cfe\.m\.jd\.com|risk_handler/.test(url)) {
    throw new Error('京东触发风控验证（' + url.slice(0, 70) + '）：需要人工拖滑块后重试');
  }
  const text = await page.evaluate(() => (document.body ? document.body.innerText.slice(0, 2000) : '')).catch(() => '');
  if (/访问异常|系统检测到当前访问存在异常/.test(text)) {
    throw new Error('淘宝页面处于「访问异常」：等冷却或手动刷新页面后重试');
  }
  if (/请完成验证|安全验证|滑块/.test(text) && !/登录/.test(text)) {
    throw new Error('页面出现安全验证：需要人工完成验证后重试');
  }
}

// 节流：批量操作时每两个动作之间至少隔 ms 毫秒（京东连发会触发滑块）
export function makeThrottle(ms = 10000) {
  let last = 0;
  return async () => {
    const wait = ms - (Date.now() - last);
    if (wait > 0) await sleep(wait);
    last = Date.now();
  };
}
