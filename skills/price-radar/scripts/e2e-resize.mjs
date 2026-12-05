// e2e-resize.mjs —— 窗口临时 resize 后的功能修复：800x600 加购 → 1920x1080 → 减一件 → 缩回 800x600
// 公共逻辑走 jd-cart-lib。
import { launchEdge, connect } from './browser-min.mjs';
import { openCart, readCart, findRow, minusOne } from './jd-cart-lib.mjs';

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
const page = await ctx.newPage();

async function setVp(p, w, h) {
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
}

const log = [];
await setVp(page, 800, 600);
await openCart(page);
const c0 = await readCart(page);
const item = c0.rows.find((r) => r.sku && r.qty);
const before = Number(item.qty);
log.push(['800x600 初始数量', before]);

// 加购
const p2 = await ctx.newPage();
await p2.goto('https://item.jd.com/' + item.sku + '.html', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
await p2.waitForTimeout(5000);
await p2.locator('#add-to-cart').first().click({ timeout: 6000 }).catch(() => {});
await p2.waitForTimeout(6000);
await p2.close().catch(() => {});
await page.waitForTimeout(2500);

// resize 到 1920x1080
await setVp(page, 1920, 1080);
await page.waitForTimeout(1500);
await openCart(page);
const c1 = await readCart(page);
const row1 = c1.rows.find((r) => r.sku === item.sku);
log.push(['resize 到 1920x1080 后', Number(row1?.qty || -1)]);

// 1920 视口下减一件
const rowLoc = await findRow(page, item.title.slice(0, 8));
if (await minusOne(rowLoc)) await page.waitForTimeout(2800);
await openCart(page);
const c2 = await readCart(page);
const row2 = c2.rows.find((r) => r.sku === item.sku);
log.push(['1920 下减一件后', Number(row2?.qty || -1)]);

// 缩回 800x600
await setVp(page, 800, 600);
await page.waitForTimeout(1500);
await openCart(page);
const c3 = await readCart(page);
const row3 = c3.rows.find((r) => r.sku === item.sku);
log.push(['缩回 800x600 后', Number(row3?.qty || -1)]);

const [initV, resizeV, minusV, backV] = log.map((x) => x[1]);
const ok = initV + 1 === resizeV && minusV === initV && backV === initV;
console.log('\n== resize 测试 ==');
for (const [k, v] of log) console.log(k + ':', v);
console.log('目标:', initV, '+1 →', initV + 1, '→ 减件回', initV, '→ 缩回仍', initV);
console.log(ok ? '✅ resize 后功能正常' : '⚠️ 有步骤不符合预期');
process.exit(ok ? 0 : 1);
