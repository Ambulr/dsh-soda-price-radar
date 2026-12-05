// e2e-taobao.mjs —— 淘宝 E2E：搜索 → 前 N 个商品 → 点卡片进详情 → 加购 → 核对 +1 → 删除 → 核对恢复
// 用法: node e2e-taobao.mjs [商品数=10] [关键词="三星 990 PRO"] [视口 如 1280x720]
// 公共逻辑走 taobao-lib。
import { launchEdge, connect, makeThrottle } from './browser-min.mjs';
import { search, clickInto, addToCart, openCart, readCart, deleteItem } from './taobao-lib.mjs';
import { TB } from './selectors.mjs';

const N = parseInt(process.argv[2], 10) || 10;
const KW = process.argv[3] || '三星 990 PRO';
const vpArg = process.argv[4] || '';

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];

let page = ctx.pages().find((p) => (p.url() || '').includes('s.taobao.com'));
if (!page) page = await ctx.newPage();
if (vpArg) {
  const [w, h] = vpArg.split('x').map(Number);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  console.log('视口:', w, 'x', h);
}

await search(page, KW);
const items = await page.evaluate((sel) => {
  const as = [...document.querySelectorAll(sel)];
  const seen = new Set();
  const out = [];
  for (const a of as) {
    const m = (a.getAttribute('href') || '').match(/id=(\d{5,})/);
    if (m && !seen.has(m[1])) {
      seen.add(m[1]);
      out.push({ itemId: m[1], title: (a.innerText || '').replace(/\s+/g, ' ').slice(0, 40) });
    }
    if (out.length >= 30) break;
  }
  return out;
}, TB.searchCard);
console.log('搜索结果商品:', items.length, '个');

const cartPage = await ctx.newPage();
const results = [];
const throttle = makeThrottle(12000); // 淘宝有频控，每个商品至少隔 12 秒
for (const it of items.slice(0, N)) {
  await throttle();
  const r = { itemId: it.itemId, title: it.title.slice(0, 18), before: '', after: '', restored: '', plusOk: false, delOk: false, note: '' };
  try {
    await page.bringToFront();
    const detail = await clickInto(page, it.itemId);
    if (!detail) { r.note = '卡片不在搜索结果'; results.push(r); console.log('⚠️', it.itemId, r.note); continue; }

    await openCart(cartPage);
    const c0 = await readCart(cartPage);
    r.before = c0.total;

    await addToCart(detail);
    await detail.close().catch(() => {});

    await openCart(cartPage);
    const c1 = await readCart(cartPage);
    r.after = c1.total;
    r.plusOk = Number(c1.total) === Number(r.before) + 1;

    const del = await deleteItem(cartPage, it.itemId);
    if (!del.ok) r.note = del.reason;
    await openCart(cartPage);
    const c2 = await readCart(cartPage);
    r.restored = c2.total;
    r.delOk = Number(c2.total) === Number(r.before);

    console.log(r.plusOk && r.delOk ? '✅' : '⚠️', it.itemId, r.title, `购物车 ${r.before} → ${r.after} → ${r.restored}`, r.note);
  } catch (e) {
    r.note = '异常:' + e.message.slice(0, 60);
    console.log('⚠️', it.itemId, r.note);
  }
  results.push(r);
  await page.waitForTimeout(3000);
}
await cartPage.close().catch(() => {});

const pass = results.filter((x) => x.plusOk && x.delOk).length;
console.log('\n== 结果 ==');
console.log('通过:', pass, '/', results.length);
const fs = await import('node:fs');
const path = await import('node:path');
const dest = path.join(process.env.TEMP || '.', 'e2e-taobao.json');
fs.writeFileSync(dest, JSON.stringify(results, null, 2), 'utf8');
console.log('已写 ' + dest);
process.exit(pass === results.length ? 0 : 1);
