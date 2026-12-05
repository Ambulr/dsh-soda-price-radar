// jd-login.mjs —— 开一个有头 Edge 停在京东登录页，让主人扫码；登录态留在 profile 里。
import path from 'node:path';
import { launchEdge, connect, sleep, outDir } from './browser-min.mjs';

// 1) 先断掉旧的自动化实例，免新实例起不来（9222 被占）
try {
  const b0 = await connect();
  await b0.close();
  console.log('已断开旧的自动化实例');
  await sleep(2500);
} catch {
  console.log('没有在跑的自动化实例');
}

// 2) 有头启动
await launchEdge();
console.log('Edge 已启动（可见窗口）');

const browser = await connect();
const ctx = browser.contexts()[0];
let page = ctx.pages().find((p) => p.url() === 'about:blank') || ctx.pages()[0];
if (!page) page = await ctx.newPage();
await page.bringToFront().catch(() => {});

await page.goto('https://passport.jd.com/new/login.aspx', { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(2500);

console.log('页面标题:', await page.title());
console.log('URL:', page.url());
const shot = path.join(outDir(), 'jd-login.png');
await page.screenshot({ path: shot }).catch(() => {});
console.log('截图:', shot);

const cookies = await ctx.cookies('https://www.jd.com').catch(() => []);
const marks = cookies.filter((c) => ['thor', 'pt_key', 'pt_pin'].includes(c.name)).map((c) => c.name);
console.log('当前登录相关 cookie:', marks.length ? marks.join(',') : '无');

console.log('---');
console.log('窗口已弹出，请在窗口里扫码或输密码。登录完成后跟我说一声。');
// 故意不关浏览器，保持会话
process.exit(0);
