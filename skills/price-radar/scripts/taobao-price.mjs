// taobao-price.mjs —— 淘宝/天猫详情页读价（从搜索结果页真实鼠标点进去，直接 goto 会触发风控）
// 用法: node taobao-price.mjs <itemId> [规格文本 如 "990PRO 2T"]
// 前提：淘宝搜索结果页已打开（先跑 taobao-search.mjs <关键词>）
import { launchEdge, connect, assertNotBlocked } from './browser-min.mjs';
import { clickIntoDetail } from './taobao-open.mjs';
import { TB } from './selectors.mjs';

const [itemId, specText] = process.argv.slice(2);
if (!itemId) { console.log('用法: node taobao-price.mjs <itemId> [规格文本]（先跑 taobao-search.mjs 打开结果页）'); process.exit(1); }

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
const searchPage = ctx.pages().find((p) => (p.url() || '').includes('s.taobao.com'));
if (!searchPage) { console.log('没有淘宝搜索结果页：先跑 node taobao-search.mjs <关键词>'); process.exit(1); }
await searchPage.bringToFront().catch(() => {});

const page = await clickIntoDetail(searchPage, itemId);
if (!page) { console.log('当前搜索结果里没有 id=' + itemId + ' 的卡片，先搜到它再查'); process.exit(1); }
console.log('URL:', page.url().slice(0, 110));
try { await assertNotBlocked(page); } catch (e) { console.log('⚠️ ' + e.message); process.exit(2); }

const read = async () =>
  await page.evaluate(({ skuSel, priceEls, priceIntSel }) => {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    const els = [...document.querySelectorAll(priceEls)]
      .map((e) => ({ cls: String(e.className).slice(0, 45), text: (e.innerText || '').replace(/\s+/g, ' ').trim() }))
      .filter((x) => x.text && /\d/.test(x.text));
    return {
      abnormal: /访问异常|安全验证|滑块/.test(t),
      title: (document.title || '').replace(/-tmall\.com天猫$/, ''),
      到手: (t.match(/到手[^\d]{0,6}(¥|￥)?\s*([\d.]+)/) || [])[2] || '',
      优惠前: (t.match(/优惠前[^\d]{0,6}(¥|￥)?\s*([\d.]+)/) || [])[2] || '',
      priceText: (t.match(/[¥￥]\s?[\d.,]+/) || [''])[0],
      priceInts: [...document.querySelectorAll(priceIntSel)].map((e) => (e.innerText || '').trim()).filter(Boolean).slice(0, 4),
      prices: els.slice(0, 10),
      skuValues: [...document.querySelectorAll(skuSel)].map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 30)),
    };
  }, { skuSel: TB.skuItem, priceEls: TB.priceEls, priceIntSel: TB.priceInt });

let cur = await read();
console.log('初始:', JSON.stringify({ title: cur.title, 到手: cur.到手, 优惠前: cur.优惠前, priceText: cur.priceText, priceInts: cur.priceInts, sku: cur.skuValues }));

if (specText) {
  const opt = page.locator(TB.skuItem).filter({ hasText: specText }).first();
  const n = await opt.count();
  console.log('规格「' + specText + '」匹配数:', n);
  if (n) {
    await opt.click({ timeout: 6000 }).catch((e) => console.log('click err:', e.message));
    await page.waitForTimeout(4000);
    cur = await read();
    console.log('选后:', JSON.stringify({ 到手: cur.到手, 优惠前: cur.优惠前, sku: cur.skuValues }));
  }
}

if (cur.abnormal) console.log('⚠️ 出现访问异常：这次数据可能不准，等几分钟再用搜索页点进去');
console.log('FINAL:', JSON.stringify({ title: cur.title, 到手: cur.到手, 优惠前: cur.优惠前 }));
process.exit(0);
