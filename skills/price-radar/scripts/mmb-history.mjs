// mmb-history.mjs —— 慢慢买查商品历史价格（需登录，先跑 mmb-login.mjs）
// 用法: node mmb-history.mjs <商品链接>
import { launchEdge, connect } from './browser-min.mjs';
import { MMB } from './selectors.mjs';

const url = process.argv[2];
if (!url) { console.log('用法: node mmb-history.mjs <商品链接>'); process.exit(1); }

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find((p) => (p.url() || '').includes('HistoryLowest')) || await ctx.newPage();

await page.goto(MMB.historyUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(2500);
await page.fill(MMB.keyInput, url);
await page.click(MMB.searchBtn);
await page.waitForTimeout(9000);

const info = await page.evaluate(() => {
  const t = document.body.innerText.replace(/\s+/g, ' ');
  const needLogin = /请先登录|请登录后/.test(t) || !!document.querySelector('iframe[src*="dist/login"]');
  const lowest = t.match(/(\d+)个月历史最低[：:]\s*([\d.]+)\((\d{4}-\d{2}-\d{2})\)/);
  const avg = t.match(/60天均价[：:]\s*([\d.]+)/);
  const title = (t.match(/商品地址：\S+\s+(.{4,90}?)\s+京东商城/) || [])[1] || (t.match(/(三星|SAMSUNG)[^。]{4,80}/) || [])[1] || '';
  const deals = [];
  const re = /(\d{4}-\d{2}-\d{2})\s+到手价[：:]\s*[￥¥]?\s*([\d.]+)/g;
  let m;
  while ((m = re.exec(t)) && deals.length < 20) deals.push({ date: m[1], price: m[2] });
  return {
    needLogin,
    title: title.replace(/\s+/g, ' ').trim().slice(0, 80),
    lowest: lowest ? { months: +lowest[1], price: +lowest[2], date: lowest[3] } : null,
    avg60: avg ? +avg[1] : null,
    deals,
    bodyLen: t.length,
  };
});

if (info.needLogin) {
  console.log('❌ 没登录慢慢买。先跑: node mmb-login.mjs，用微信扫码');
  process.exit(2);
}
// 报价格前先确认来源平台与店铺：慢慢买只给「这个商品链接」的历史价，
// 不列店铺；官方旗舰店 / 自营店的价格才算「官方价」。
const source = /item\.jd\.com/.test(url) ? '京东' : /tmall\.com/.test(url) ? '天猫' : /taobao\.com/.test(url) ? '淘宝' : '其他';
console.log(JSON.stringify({ source, url, ...info }, null, 2));
process.exit(0);
