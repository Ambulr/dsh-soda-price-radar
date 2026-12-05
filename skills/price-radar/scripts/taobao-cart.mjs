// taobao-cart.mjs —— 淘宝加购：搜索结果页点卡片进详情 → 可选规格 → 加购 → 购物车核对
// 用法: node taobao-cart.mjs <itemId> [规格文本，如 "990PRO 2T"]
// 前提：淘宝搜索结果页已打开（先跑 taobao-search.mjs）
import { launchEdge, connect } from './browser-min.mjs';
import { clickInto, addToCart, openCart, readCart } from './taobao-lib.mjs';
import { TB } from './selectors.mjs';

const [itemId, specText] = process.argv.slice(2);
if (!itemId) { console.log('用法: node taobao-cart.mjs <itemId> [规格文本]（先跑 taobao-search.mjs）'); process.exit(1); }

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
const searchPage = ctx.pages().find((p) => (p.url() || '').includes('s.taobao.com'));
if (!searchPage) { console.log('没有淘宝搜索结果页：先跑 node taobao-search.mjs <关键词>'); process.exit(1); }
await searchPage.bringToFront().catch(() => {});

const page = await clickInto(searchPage, itemId);
if (!page) { console.log('当前搜索结果里没有 id=' + itemId + ' 的卡片'); process.exit(1); }
console.log('页面:', page.url().slice(0, 110));

if (specText) {
  const opt = page.locator(TB.skuItem).filter({ hasText: specText }).first();
  const n = await opt.count();
  console.log('规格「' + specText + '」匹配数:', n);
  if (n) {
    await opt.click({ timeout: 6000 }).catch((e) => console.log('选规格失败:', e.message));
    await page.waitForTimeout(3000);
  }
}

const ok = await addToCart(page);
console.log('已点加购:', ok);

const cartPage = ctx.pages().find((p) => (p.url() || '').includes('cart.taobao.com')) || (await ctx.newPage());
await openCart(cartPage);
const cart = await readCart(cartPage);
console.log('购物车核对:', JSON.stringify({ total: cart.total, rows: cart.rows.length, hasItem: cart.rows.some((r) => r.itemId === itemId) }));
process.exit(0);
