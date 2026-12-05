// mmb-check.mjs —— 慢慢买登录态检查（查历史价需要登录）
import { launchEdge, connect } from './browser-min.mjs';
import { MMB } from './selectors.mjs';

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
const page = await ctx.newPage();
await page.goto(MMB.historyUrl, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
await page.waitForTimeout(6000);

const info = await page.evaluate(() => {
  const t = document.body.innerText.replace(/\s+/g, ' ');
  return {
    url: location.href.slice(0, 90),
    onLoginPage: /login/i.test(location.href) || /登录\s*\|/.test(t.slice(0, 200)),
    nick: (t.match(/([\u4e00-\u9fa5A-Za-z0-9_]{2,20})\s*\|/) || [])[1] || '',
  };
});
console.log(JSON.stringify(info, null, 2));
console.log(info.onLoginPage ? '❌ 未登录（需要 node mmb-login.mjs 微信扫码）' : '✅ 已登录');
process.exit(0);
