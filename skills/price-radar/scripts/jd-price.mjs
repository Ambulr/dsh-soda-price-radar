// jd-price.mjs —— 进京东商品详情页，按型号/容量点选规格，读真实成交价
// 用法: node jd-price.mjs <skuId> [型号关键词] [容量 如 1TB]
// 例:   node jd-price.mjs 100045627653 "990 PRO" 2TB
//
// 背景：搜索列表价是「默认型号 + 默认容量」的展示价，同一个详情页里「颜色」维度
// 混着 990 PRO / 990 EVO Plus / 990 / 9100 PRO 等不同型号，容量是另一个维度。
// 只有点对这两个维度，.product-price--main 才是真实成交价。
import { launchEdge, connect, isJdPage } from './browser-min.mjs';
import { JD } from './selectors.mjs';

const [skuId, modelArg, capArg] = process.argv.slice(2);
if (!skuId) {
  console.log('用法: node jd-price.mjs <skuId> [型号关键词] [容量]');
  process.exit(1);
}

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find(isJdPage) || ctx.pages()[0];
if (!page) page = await ctx.newPage();

await page.goto('https://item.jd.com/' + skuId + '.html', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch((e) => console.log('goto err:', e.message));
await page.waitForTimeout(5000);

const readPrice = async () =>
  await page.evaluate(({ priceSel, strikeSel, titleSel }) => {
    const q = (s) => document.querySelector(s);
    return {
      price: q(priceSel)?.innerText.trim() || '',
      strike: q(strikeSel)?.innerText.trim() || '',
      title: (q(titleSel)?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90),
    };
  }, { priceSel: JD.price, strikeSel: JD.priceList, titleSel: JD.title });

const listSpecs = async () =>
  await page.evaluate((specSel) => {
    const out = [];
    for (const el of document.querySelectorAll(specSel)) {
      const t = (el.innerText || '').replace(/\s+/g, ' ').trim();
      if (!t) continue;
      out.push({
        text: t.slice(0, 45),
        selected: String(el.className).includes('--selected'),
        unavailable: String(el.className).includes('--unavailable'),
      });
    }
    return out;
  }, JD.specItem);

// 用 playwright 的真实点击（evaluate 里 el.click() 对 React 组件不可靠）
async function pick(matchText) {
  const loc = page
    .locator(JD.specItem)
    .filter({ hasText: matchText });
  const n = await loc.count();
  if (!n) return { ok: false, reason: '没匹配到可选项: ' + matchText };
  try {
    await loc.first().click({ timeout: 6000 });
  } catch (e) {
    return { ok: false, reason: '点击失败: ' + e.message };
  }
  await page.waitForTimeout(3500);
  return { ok: true, matched: await loc.first().innerText().catch(() => '') };
}

console.log('SKU:', skuId);
console.log('页面可选项:', JSON.stringify(await listSpecs()));
console.log('初始价:', JSON.stringify(await readPrice()));

if (modelArg) {
  console.log('点型号「' + modelArg + '」:', JSON.stringify(await pick(modelArg)));
  console.log('-> ', JSON.stringify(await readPrice()));
}
if (capArg) {
  console.log('点容量「' + capArg + '」:', JSON.stringify(await pick(capArg)));
  console.log('-> ', JSON.stringify(await readPrice()));
}

const final = await readPrice();
console.log('FINAL:', JSON.stringify(final));
process.exit(0);
