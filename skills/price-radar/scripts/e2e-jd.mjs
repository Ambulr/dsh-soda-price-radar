// e2e-jd.mjs —— 京东购物车 E2E：读购物车 → 每个商品「加购 → 数量+1 → 减一件 → 恢复」
// 用法: node e2e-jd.mjs [商品数=10] [视口 如 1280x720]
// 用购物车现有商品测，测试后数量恢复原值；公共逻辑走 jd-cart-lib。
import { launchEdge, connect, makeThrottle } from './browser-min.mjs';
import { openCart, readCart, findRow, minusOne } from './jd-cart-lib.mjs';

const N = parseInt(process.argv[2], 10) || 10;
const vpArg = process.argv[3] || '';

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
const page = await ctx.newPage();

if (vpArg) {
  const [w, h] = vpArg.split('x').map(Number);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  console.log('视口:', w, 'x', h);
}

await openCart(page);
const c0 = await readCart(page);
console.log('购物车:', c0.total, '| 行数:', c0.rows.length);
const items = c0.rows.filter((r) => r.sku && r.qty).slice(0, N);
console.log('测试商品:', items.length, '个\n');

const results = [];
const throttle = makeThrottle(10000); // 京东连发会触发滑块，每个商品至少隔 10 秒
for (const it of items) {
  await throttle();
  const before = Number(it.qty);
  // 加购
  const p2 = await ctx.newPage();
  await p2.goto('https://item.jd.com/' + it.sku + '.html', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await p2.waitForTimeout(5000);
  const btn = p2.locator('#add-to-cart');
  let clicked = false;
  if (await btn.count()) {
    await btn.first().click({ timeout: 6000 }).catch(() => {});
    clicked = true;
  }
  await p2.waitForTimeout(6000);
  await p2.close().catch(() => {});
  await page.waitForTimeout(2500);

  await openCart(page);
  const c1 = await readCart(page); // 加购后刷新再读
  const row = c1.rows.find((r) => r.sku === it.sku) || c1.rows.find((r) => r.title.slice(0, 6) === it.title.slice(0, 6));
  const after = row ? Number(row.qty) : -1;
  const plusOk = after === before + 1;

  // 减一件恢复
  let restored = -1;
  if (row) {
    const rowLoc = await findRow(page, it.title.slice(0, 8));
    if (await minusOne(rowLoc)) {
      await page.waitForTimeout(2800);
      await openCart(page);
      const c2 = await readCart(page);
      const row2 = c2.rows.find((r) => r.sku === it.sku);
      restored = row2 ? Number(row2.qty) : -1;
    }
  }
  const finalOk = restored === before;
  results.push({ sku: it.sku, title: it.title.slice(0, 18), before, after, restored, plusOk, finalOk, clicked });
  console.log((plusOk && finalOk ? '✅' : '⚠️'), it.sku, it.title.slice(0, 16), `数量 ${before} → ${after} → ${restored}`);
  await page.waitForTimeout(1500);
}

const pass = results.filter((r) => r.plusOk && r.finalOk).length;
console.log('\n== 结果 ==');
console.log('通过:', pass, '/', results.length);
const fs = await import('node:fs');
const path = await import('node:path');
const dest = path.join(process.env.TEMP || '.', 'e2e-jd.json');
fs.writeFileSync(dest, JSON.stringify(results, null, 2), 'utf8');
console.log('已写 ' + dest);
process.exit(pass === results.length ? 0 : 1);
