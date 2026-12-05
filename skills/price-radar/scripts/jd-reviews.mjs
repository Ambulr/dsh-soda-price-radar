// jd-reviews.mjs —— 京东商品评价（详情页 + 展开评价详情：好评/差评筛选，真实鼠标点击）
// 用法: node jd-reviews.mjs <skuId>
// 为什么不用 club.jd.com 接口：接口会限频（连发几次返回空），详情页展开评价反而稳定。
import fs from 'node:fs';
import path from 'node:path';
import { launchEdge, connect, outDir, isItemPage } from './browser-min.mjs';
import { JD } from './selectors.mjs';

const [skuId] = process.argv.slice(2);
if (!skuId) { console.log('用法: node jd-reviews.mjs <skuId>'); process.exit(1); }

function extractSamples(seg) {
  const out = [];
  const re = /([\u4e00-\u9fa5A-Za-z0-9_*·]{2,14})\s+(?:该店铺购买≥\d+次\s+)?(\d{4}-\d{2}-\d{2}|\d{2}-\d{2})\s+([\s\S]{10,180}?)(?=\s+[\u4e00-\u9fa5A-Za-z0-9_*·]{2,14}\s+(?:该店铺购买≥\d+次\s+)?(?:\d{4}-\d{2}-\d{2}|\d{2}-\d{2})|\s+商家：|$)/g;
  let m;
  while ((m = re.exec(seg)) !== null && out.length < 6) {
    out.push({ user: m[1], date: m[2], text: m[3].replace(/\s+/g, ' ').trim().slice(0, 160) });
  }
  return out;
}

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find((p) => isItemPage(p) && (p.url() || '').includes(skuId));
if (!page || !(page.url() || '').includes(skuId)) {
  page = await ctx.newPage();
  await page.goto('https://item.jd.com/' + skuId + '.html', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch((e) => console.log('goto err:', e.message));
  await page.waitForTimeout(7000);
}
await page.bringToFront().catch(() => {});

// 滚到评价区
// 滚到评价区：先小步滚，40 屏还没出现就直到底部再找
for (let i = 0; i < 40; i++) {
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(400);
  if (await page.evaluate((sel) => !!document.querySelector(sel), JD.allCommentsBtn)) break;
}
if (!(await page.evaluate((sel) => !!document.querySelector(sel), JD.allCommentsBtn))) {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(3000);
}
await page.waitForTimeout(1500);

// 真实点击「全部评价」→ 页面展开评价详情（#comment）
const btn = await page.evaluate((sel) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
}, JD.allCommentsBtn);
if (btn) {
  await page.mouse.move(btn.x - 200, btn.y - 80, { steps: 10 });
  await page.waitForTimeout(300);
  await page.mouse.move(btn.x, btn.y, { steps: 6 });
  await page.waitForTimeout(300);
  await page.mouse.click(btn.x, btn.y);
  await page.waitForTimeout(5000);
}

// 摘标签/好评率（展开前后都能读）
const base = await page.evaluate((sel) => {
  const root = document.querySelector(sel);
  const t = (root ? root.innerText : document.body.innerText).replace(/\s+/g, ' ').trim();
  const tags = [...t.matchAll(/([\u4e00-\u9fa5]{2,8})\s+(\d{2,6})/g)]
    .filter((m) => !/年|月|日/.test(m[1]))
    .slice(0, 15)
    .map((m) => ({ name: m[1], count: Number(m[2]) }));
  return {
    goodRate: (t.match(/超?\s*([\d.]+)%\s*买家赞不绝口/) || [])[1] || '',
    commentTotal: (t.match(/买家评价\(([^)]+)\)/) || t.match(/商品评价\(([^)]+)\)/) || [])[1] || '',
    tags,
  };
}, JD.commentRoot);

// 逐个点筛选 tab（好评/差评），读整段文本
async function readTab(tabName) {
  const pos = await page.evaluate((name) => {
    const el = [...document.querySelectorAll('span, div, a, li')].find((e) => (e.innerText || '').trim() === name);
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  }, tabName);
  if (!pos) return null;
  await page.mouse.move(pos.x - 110, pos.y - 55, { steps: 8 });
  await page.waitForTimeout(250);
  await page.mouse.move(pos.x, pos.y, { steps: 6 });
  await page.waitForTimeout(250);
  await page.mouse.click(pos.x, pos.y);
  await page.waitForTimeout(5000);
  return await page.evaluate((name) => {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    const i = t.indexOf(name + ' ');
    const seg = i >= 0 ? t.slice(i, i + 2600) : '';
    return { seg, tabCount: (seg.match(new RegExp(name + '\\s+(\\d+万?\\+?|\\d+)')) || [])[1] || '' };
  }, tabName);
}

const result = { skuId, ...base, reviews: {} };
for (const tab of [JD.commentTabs[0], JD.commentTabs[2]]) {
  const r = await readTab(tab);
  if (r && r.seg) {
    result.reviews[tab] = { count: r.tabCount, samples: extractSamples(r.seg), text: r.seg.slice(0, 1800) };
  } else {
    result.reviews[tab] = { count: '', samples: [], text: '（没点到这个 tab）' };
  }
  await page.waitForTimeout(1500);
}

// 好评可能刷量（主人 2026-12-06 提醒）：从数据形态给可疑度提示
function judgeSuspectJd(rate, tags, samples) {
  const s = [];
  if (Number(rate) >= 99.5) s.push('好评率 ≥99.5%，几乎无差评');
  const badWords = /差|难用|退货|假|坑|骗|质量不行|缩水|翻车/;
  if (tags.length >= 5 && !tags.some((t) => badWords.test(t.name))) s.push('标签全是正面词，没有负面标签');
  const short = samples.filter((x) => (x.text || '').length < 12).length;
  if (samples.length >= 3 && short / samples.length > 0.6) s.push('样本评论大多很短，像凑单好评');
  const dates = samples.map((x) => x.date).filter(Boolean);
  if (dates.length >= 3 && new Set(dates).size === 1) s.push('样本评论日期完全相同');
  return s;
}

const brief = {
  skuId,
  goodRate: result.goodRate,
  commentTotal: result.commentTotal,
  tags: result.tags,
  suspect: judgeSuspectJd(result.goodRate, result.tags, result.reviews['好评'].samples),
  好评: { count: result.reviews['好评'].count, samples: result.reviews['好评'].samples.length },
  差评: { count: result.reviews['差评'].count, samples: result.reviews['差评'].samples.length },
};
console.log(JSON.stringify(brief, null, 2));
console.log('\n— 差评样本 —');
for (const s of result.reviews['差评'].samples) console.log('·', s.date, s.user, '|', s.text.slice(0, 110));

const dest = path.join(outDir(), 'jd-reviews-' + skuId + '.json');
fs.writeFileSync(dest, JSON.stringify(result, null, 2), 'utf8');
console.log('已写 ' + dest);
process.exit(0);
