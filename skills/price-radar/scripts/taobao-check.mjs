// taobao-check.mjs —— 淘宝登录态检查
import { launchEdge, connect } from './browser-min.mjs';

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
const page = await ctx.newPage();
await page.goto('https://i.taobao.com/my_itaobao', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
await page.waitForTimeout(6000);

const info = await page.evaluate(() => {
  const t = document.body.innerText.replace(/\s+/g, ' ');
  return {
    url: location.href.slice(0, 90),
    loggedIn: /我的淘宝|已买到的宝贝|购物车/.test(t),
    cartCount: (t.match(/购物车\s*(\d+)/) || [])[1] || '',
    needLogin: /登录|请登录/.test(t.slice(0, 200)) && !/我的淘宝/.test(t.slice(0, 400)),
  };
});
console.log(JSON.stringify(info, null, 2));
console.log(info.needLogin ? '❌ 未登录（需要 node taobao-login.mjs 扫码）' : '✅ 已登录');
process.exit(0);
