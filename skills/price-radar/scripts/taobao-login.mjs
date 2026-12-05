// taobao-login.mjs —— 开有头 Edge 停在淘宝扫码登录页；登录态留在 profile 里
import path from 'node:path';
import { launchEdge, connect, sleep, outDir } from './browser-min.mjs';

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find((p) => p.url().includes('login.taobao') || p.url().includes('login.tmall'))
  || ctx.pages().find((p) => (p.url() || '') === 'about:blank')
  || ctx.pages()[0];
if (!page) page = await ctx.newPage();
await page.bringToFront().catch(() => {});

await page.goto('https://login.taobao.com/member/login.jhtml', { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(3500);

// 二维码 tab（有的版本默认就是扫码）
try {
  const qrTab = page.locator('text=扫码登录').first();
  if (await qrTab.count()) {
    await qrTab.click({ timeout: 3000 });
    await page.waitForTimeout(2000);
  }
} catch {}

const shot = path.join(outDir(), 'taobao-login.png');
await page.screenshot({ path: shot }).catch(() => {});
console.log('页面标题:', await page.title());
console.log('URL:', page.url());
console.log('截图:', shot);
console.log('窗口已置前：请用手机淘宝扫码（或点「扫码登录」）。');
process.exit(0);
