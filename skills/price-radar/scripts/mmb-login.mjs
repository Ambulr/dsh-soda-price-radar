// mmb-login.mjs —— 打开慢慢买微信扫码登录框；登录态留在 profile 里
import path from 'node:path';
import { launchEdge, connect, sleep, outDir } from './browser-min.mjs';

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find((p) => p.url().includes('dist/login')) || ctx.pages().find((p) => (p.url() || '') === 'about:blank');
if (!page) page = await ctx.newPage();
await page.bringToFront().catch(() => {});

await page.goto('https://home.manmanbuy.com/dist/login.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(3000);

const shot = path.join(outDir(), 'mmb-login.png');
await page.screenshot({ path: shot }).catch(() => {});
console.log('页面标题:', await page.title());
console.log('URL:', page.url());
console.log('截图:', shot);
console.log('窗口已置前：请用微信扫码登录。');
process.exit(0);
