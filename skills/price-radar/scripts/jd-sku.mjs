// jd-sku.mjs —— 进商品详情页，定位主价格元素 + 规格选择器
// 页面改版时用它重新摸选择器。
// 用法: node jd-sku.mjs <skuId>
import { launchEdge, connect, isJdPage } from './browser-min.mjs';
import { JD } from './selectors.mjs';

const sku = process.argv[2];
if (!sku) { console.log('用法: node jd-sku.mjs <skuId>'); process.exit(1); }

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find(isJdPage) || ctx.pages()[0];
if (!page) page = await ctx.newPage();

await page.goto('https://item.jd.com/' + sku + '.html', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch((e) => console.log('goto err', e.message));
await page.waitForTimeout(5000);

const info = await page.evaluate(({ specAnySel, specGroupSel }) => {
  // 1) 找所有「纯价格文本」的最内层元素
  const hits = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
  let n;
  while ((n = w.nextNode())) {
    const t = (n.innerText || '').trim();
    if (t.length < 40 && /^[¥￥\s*[\d,]+(\.\d+)?$/.test(t)) {
      hits.push({ tag: n.tagName, cls: String(n.className).slice(0, 70), id: n.id, text: t });
    }
  }
  // 2) 规格项（含选中态）
  const items = [...document.querySelectorAll(specAnySel)].map((e) => ({
    cls: String(e.className),
    text: (e.innerText || '').trim().slice(0, 40),
  }));
  // 3) 规格分组标题
  const groups = [...document.querySelectorAll(specGroupSel)]
    .map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 10);
  return { url: location.href, hits: hits.slice(0, 30), items: items.slice(0, 40), groups };
}, { specAnySel: JD.specAny, specGroupSel: JD.specGroup });
console.log(JSON.stringify(info, null, 2));
process.exit(0);
