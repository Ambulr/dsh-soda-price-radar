// jd-cart.mjs —— 选规格 → 校验价 → 加购 → 关浏览器
// 用法: node jd-cart.mjs <skuId> [型号关键词] [容量，如 2TB]
import path from 'node:path';
import { launchEdge, connect, killEdge, sleep, outDir, isJdPage, assertNotBlocked } from './browser-min.mjs';
import { JD } from './selectors.mjs';
const [skuId, modelArg, capArg] = process.argv.slice(2);
if (!skuId) {
  console.log('用法: node jd-cart.mjs <skuId> [型号关键词] [容量]');
  process.exit(1);
}

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find(isJdPage) || ctx.pages()[0];
if (!page) page = await ctx.newPage();

await page.goto('https://item.jd.com/' + skuId + '.html', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch((e) => console.log('goto err:', e.message));
await page.waitForTimeout(5000);
try { await assertNotBlocked(page); } catch (e) { console.log('⚠️ ' + e.message); process.exit(2); }

async function pick(matchText) {
  const loc = page.locator(JD.specItem).filter({ hasText: matchText });
  if (!(await loc.count())) return { ok: false, reason: '没匹配到: ' + matchText };
  await loc.first().click({ timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(3500);
  return { ok: true, matched: (await loc.first().innerText().catch(() => '')).trim() };
}

if (modelArg) console.log('选型号:', JSON.stringify(await pick(modelArg)));
if (capArg) console.log('选容量:', JSON.stringify(await pick(capArg)));

const before = await page.evaluate(({ priceSel, titleSel }) => ({
  price: document.querySelector(priceSel)?.innerText.trim() || '',
  title: (document.querySelector(titleSel)?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90),
}), { priceSel: JD.price, titleSel: JD.title });
console.log('确认规格:', JSON.stringify(before));

// 加购：先试真按钮 #add-to-cart（2026-11-30 验证，坐标法在跨平台卡片副本上翻车过）
let clicked = false;
try {
  const btn = page.locator(JD.addToCart);
  if ((await btn.count()) > 0) {
    await btn.first().click({ timeout: 6000 });
    clicked = true;
    console.log('已点 #add-to-cart');
  }
} catch (e) {
  console.log('点 #add-to-cart 失败:', e.message);
}

// 兜底：找可见的叶子节点「加入购物车」，scrollIntoView 后取视口坐标
if (!clicked) {
  console.log('没有 #add-to-cart，退回坐标法');
  const spot = await page.evaluate(() => {
    for (const leaf of document.querySelectorAll('button, a, span, div')) {
      if (leaf.children.length > 0) continue;
      if ((leaf.textContent || '').trim() !== '加入购物车') continue;
      const r0 = leaf.getBoundingClientRect();
      let vis = false;
      try { vis = leaf.checkVisibility(); } catch { vis = r0.width > 0 && r0.height > 0; }
      if (!vis || r0.width < 20 || r0.height < 8) continue;
      if (r0.y < 0) continue; // 跳过视口上方被藏起来的跨平台卡片
      leaf.scrollIntoView({ block: 'center' });
      const r = leaf.getBoundingClientRect();
      return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
    }
    return null;
  });
  console.log('加购坐标:', JSON.stringify(spot));
  if (spot) {
    await page.waitForTimeout(900);
    await page.mouse.click(spot.x, spot.y);
    clicked = true;
  }
}

if (clicked) {
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(outDir(), 'jd-cart.png') }).catch(() => {});
  const state = await page.evaluate((priceSel) => {
    const t = document.body.innerText;
    return {
      signals: ['已成功加入购物车', '已加入购物车', '购物车中已有', '去购物车结算', '已添加'].filter((k) => t.includes(k)),
      needSpec: /请选择|请先选择/.test(t),
      toast: (t.match(/已成功加入.{0,30}/) || [''])[0],
      price: document.querySelector(priceSel)?.innerText.trim() || '',
    };
  }, JD.price);
  console.log('加购后状态:', JSON.stringify(state));

  // 去购物车页核对——以购物车为准，别只看详情页信号
  const cartPage = await ctx.newPage();
  await cartPage.goto('https://cart.jd.com/cart_index', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await cartPage.waitForSelector(JD.cartRow, { timeout: 15000 }).catch(() => console.log('⚠️ 购物车列表没等到'));
  await cartPage.waitForTimeout(1500);
  const kw = (before.title || '').slice(0, 12).replace(/\s/g, '');
  const cart = await cartPage
    .evaluate((kw2) => {
      const t = document.body.innerText;
      return {
        total: (t.match(/购物车\((\d+)\)/) || [])[1] || '',
        hasItem: kw2 ? t.replace(/\s/g, '').includes(kw2) : false,
      };
    }, kw)
    .catch(() => ({ total: '', hasItem: false }));
  console.log('购物车核对:', JSON.stringify(cart));
  if (cart.total) console.log(cart.hasItem ? '✅ 加购成功（购物车里能看到该商品）' : '⚠️ 购物车数量没变/商品不在，加购可能没生效');
  await cartPage.close().catch(() => {});
}

await b.close().catch(() => {});
killEdge();
await sleep(1500);
console.log('浏览器已关闭');
process.exit(0);
