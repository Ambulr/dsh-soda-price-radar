// jd-cart-remove.mjs —— 从京东购物车减一件 / 删整行（按标题关键词匹配）
// 用法: node jd-cart-remove.mjs "<关键词>"
// 逻辑走 jd-cart-lib：数量>1 减一件；=1 删整行；读不到数量就停手。
import { launchEdge, connect, assertNotBlocked, isJdPage } from './browser-min.mjs';
import { openCart, readCart, findRow, readQty, minusOne, deleteRow, closeStaleDialog } from './jd-cart-lib.mjs';

const [keyword] = process.argv.slice(2);
if (!keyword) { console.log('用法: node jd-cart-remove.mjs "<关键词>"'); process.exit(1); }
const esc = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
// 复用已有的京东购物车页，没有才新开（别每次攒一个 tab）
let page = ctx.pages().find((p) => isJdPage(p) && (p.url() || '').includes('cart.jd.com')) || (await ctx.newPage());
await openCart(page);
await closeStaleDialog(page);
try { await assertNotBlocked(page); } catch (e) { console.log('⚠️ ' + e.message); process.exit(2); }

const before = await readCart(page);
const row = await findRow(page, new RegExp(esc, 'i'));
const rows = await row.count();
console.log('购物车现有:', before.total, '| 匹配行:', rows);
if (!rows) { console.log('购物车里没有标题含「' + keyword + '」的商品'); process.exit(1); }

const qty = await readQty(row);
if (!qty) { console.log('⚠️ 读不到合法数量，停止操作，不删任何东西'); process.exit(1); }
console.log('当前数量:', qty);

if (qty > 1) {
  const ok = await minusOne(row);
  console.log('减号按钮:', ok ? 1 : 0);
  if (ok) {
    await page.waitForTimeout(2800);
    const afterQty = await readQty(row);
    console.log('数量:', qty, '→', afterQty, afterQty === qty - 1 ? '✅ 减一件成功' : '⚠️ 数量没变');
  }
} else {
  const r = await deleteRow(page, row);
  console.log('行内删除:', r.ok ? 1 : 0, r.reason || '');
}

const after = await readCart(page);
console.log('删除后:', JSON.stringify({ before: before.total, after: after.total }));
if (after.total && before.total && Number(after.total) < Number(before.total)) console.log('✅ 删除成功');
process.exit(0);
