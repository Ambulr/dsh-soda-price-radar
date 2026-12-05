// taobao-cart-remove.mjs —— 从淘宝购物车删除指定商品
// 用法: node taobao-cart-remove.mjs <itemId>
// 逻辑走 taobao-lib：勾选行 → 行内删除 → .ant-modal 里点「删除」。
import { launchEdge, connect } from './browser-min.mjs';
import { openCart, readCart, deleteItem } from './taobao-lib.mjs';

const [itemId] = process.argv.slice(2);
if (!itemId) { console.log('用法: node taobao-cart-remove.mjs <itemId>'); process.exit(1); }

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find((p) => (p.url() || '').includes('cart.taobao.com')) || (await ctx.newPage());
await openCart(page);

const before = await readCart(page);
const row = before.rows.find((r) => r.itemId === itemId);
if (!row) { console.log('购物车里没有 id=' + itemId + ' 的商品'); process.exit(1); }
console.log('删除:', row.title, '| 现有', before.total);

const r = await deleteItem(page, itemId);
const after = await readCart(page);
console.log('删除后:', JSON.stringify({ before: before.total, after: after.total }), r.ok ? '' : r.reason);
if (Number(after.total) === Number(before.total) - 1) console.log('✅ 删除成功');
process.exit(0);
