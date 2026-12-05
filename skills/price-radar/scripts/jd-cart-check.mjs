// jd-cart-check.mjs —— 回读京东购物车，验证商品在不在
// 用法: node jd-cart-check.mjs [关键词，如 "990 PRO"]
// 逻辑走 jd-cart-lib，和 jd-cart-remove 同一套读法。
import { launchEdge, connect, isJdPage } from './browser-min.mjs';
import { openCart, readCart } from './jd-cart-lib.mjs';

const kw = process.argv[2] || '';

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find((p) => isJdPage(p) && (p.url() || '').includes('cart.jd.com')) || (await ctx.newPage());
await openCart(page);

const cart = await readCart(page);
const hasKeyword = kw
  ? cart.rows.some((r) => new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(r.title))
  : null;

console.log(JSON.stringify({ total: cart.total, rows: cart.rows.length, hasKeyword, titles: cart.rows.map((r) => r.title) }, null, 2));
process.exit(0);
