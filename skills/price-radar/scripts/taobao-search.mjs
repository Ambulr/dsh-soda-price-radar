// taobao-search.mjs —— 淘宝/天猫搜索，抓卡片（标题 / 价格 / 店铺 / itemId+skuId）
// 用法: node taobao-search.mjs "关键词"
// ⚠️ 淘宝有频控：不要连刷，每次间隔 30 秒以上。
import fs from 'node:fs';
import path from 'node:path';
import { connect, findOrOpenPage, outDir } from './browser-min.mjs';
import { TB } from './selectors.mjs';

const kw = process.argv.slice(2).join(' ').trim();
if (!kw) { console.log('用法: node taobao-search.mjs 关键词'); process.exit(1); }

const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find((p) => (p.url() || '').includes('s.taobao.com'));
if (!page) page = await findOrOpenPage(b, 'https://s.taobao.com/', (p) => (p.url() || '').includes('s.taobao.com'));
await page.waitForTimeout(2500);

// 真实搜索框模拟：首页搜索框会弹遮罩/不跳，但结果页顶部的 input[name=q] 回车有效
const box = page.locator('input[name="q"]').first();
if (await box.count()) {
  await box.fill(kw).catch((e) => console.log('fill err:', e.message));
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape').catch(() => {}); // 关联想下拉
  await page.waitForTimeout(300);
  await box.press('Enter').catch((e) => console.log('enter err:', e.message));
} else {
  // 兜底：页面没有搜索框时才直接改链接
  console.log('没找到搜索框，退回直接改 URL');
  await page.goto('https://s.taobao.com/search?q=' + encodeURIComponent(kw), {
    waitUntil: 'domcontentloaded', timeout: 45000,
  }).catch((e) => console.log('goto err:', e.message));
}
await page.waitForTimeout(9000);

const data = await page.evaluate(({ priceIntSel, priceFloatSel, shopSel }) => {
  // 淘宝搜索的卡片本身是一个 <a>（class 含 doubleCardWrapper），id/skuId 都在 href 里
  const links = [...document.querySelectorAll('a[href*="item.taobao.com"], a[href*="detail.tmall.com"]')];
  const out = [];
  const seen = new Set();
  for (const a of links) {
    const href = (a.getAttribute('href') || '').replace(/^\/\//, 'https://');
    const itemId = (href.match(/[?&]id=(\d+)/) || [])[1] || '';
    if (!itemId || seen.has(itemId)) continue;
    seen.add(itemId);
    const skuId = (href.match(/[?&]skuId=(\d+)/) || [])[1] || '';
    const text = (a.innerText || '').replace(/\s+/g, ' ').trim();
    const priceInt = a.querySelector(priceIntSel)?.innerText || '';
    const priceFloat = a.querySelector(priceFloatSel)?.innerText || '';
    const price = (priceInt + priceFloat).replace(/\s+/g, '');
    const shop = (a.querySelector(shopSel)?.innerText || '').trim();
    out.push({
      itemId, skuId, price, shop,
      sales: (text.match(/(\d+\+?人付款|\d+\+?人加购)/) || [])[1] || '',
      title: text.slice(0, 70),
      // 报价格只认自营 / 官方旗舰店；专营 / 二手 / 批发 / 小店只作参考
      official: /自营|旗舰店|官方/.test(shop) && !/专营|二手|拍|小店|批发|拆机|服务器/.test(shop),
      href,
    });
  }
  return { url: location.href, count: out.length, captcha: /访问异常|滑块|安全验证/.test(document.body.innerText), items: out };
}, { priceIntSel: TB.cardPriceInt, priceFloatSel: TB.cardPriceFloat, shopSel: TB.cardShopName });

if (data.captcha) console.log('⚠️ 页面有访问异常/验证提示：等一分钟再试，别连刷');
console.log('=== ' + kw + ' === 卡片数 ' + data.count);
for (const it of data.items) console.log('  ' + it.price + '\t' + it.shop + '\t' + it.itemId + (it.skuId ? ' sku=' + it.skuId : '') + '\t' + it.title);

const dest = path.join(outDir(), 'taobao-search.json');
fs.writeFileSync(dest, JSON.stringify(data, null, 2), 'utf8');
console.log('已写 ' + dest);
process.exit(0);
