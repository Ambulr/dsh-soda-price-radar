// jd-run.mjs —— 批量抓京东搜索结果
// 用法: node jd-run.mjs "关键词" ["!关键词"]   （前缀 ! 表示不做自营筛选）
import fs from 'node:fs';
import path from 'node:path';
import { connect, outDir, isJdPage } from './browser-min.mjs';
import { JD } from './selectors.mjs';

const raw = process.argv.slice(2);
if (!raw.length) { console.log('用法: node jd-run.mjs 关键词...'); process.exit(1); }

const b = await connect();
const ctx = b.contexts()[0];
let page = ctx.pages().find(isJdPage) || ctx.pages()[0];
if (!page) page = await ctx.newPage();

const results = [];

for (const arg of raw) {
  const selfOnly = !arg.startsWith('!');
  const kw = arg.replace(/^!/, '');
  const url = 'https://search.jd.com/Search?keyword=' + encodeURIComponent(kw) + '&enc=utf-8';
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(2500);

  let clicked = false;
  if (selfOnly) {
    try {
      const btn = page.locator('text=京东自营').first();
      if ((await btn.count()) > 0) {
        await btn.click({ timeout: 5000 });
        clicked = true;
        await page.waitForTimeout(4000);
      }
    } catch {}
  }

  const info = await page.evaluate((sel) => {
    const cards = [...document.querySelectorAll(sel)];
    const out = cards.map((c) => {
      const lines = (c.innerText || '').split('\n').map((s) => s.trim()).filter(Boolean);
      const a = c.querySelector('a[href*="item.jd.com"]');
      const shop = lines[lines.length - 1] || '';
      // 2026-12-07 修：新版搜索卡片的链接不在卡片内部，`a[href*="item.jd.com"]`
      // 基本取不到（href 全空 → 拿不到 SKU，jd-price 没法用）。退一步：先读外层的
      // data-sku，再从任意 a 的 href 里抠数字。
      const holder = c.closest('[data-sku]') || c.querySelector('[data-sku]');
      let sku = holder ? holder.getAttribute('data-sku') : '';
      if (!sku) {
        const anyA = c.querySelector('a[href]');
        const m = anyA ? (anyA.getAttribute('href') || '').match(/(\d{6,})/) : null;
        if (m) sku = m[1];
      }
      return {
        sku,
        href: a ? a.getAttribute('href') : '',
        lines,
        shop,
        // 报价格只认自营 / 官方旗舰店；拍拍二手、第三方套装只作参考
        official: /自营|旗舰店/.test(shop) && !/拍拍二手|二手/.test(shop),
      };
    });
    return { url: location.href, count: out.length, out };
  }, JD.searchCard);

  results.push({ kw, selfOnly, clicked, ...info });
  console.log('=== ' + kw + ' === 自营筛选 ' + clicked + ' 卡片数 ' + info.count);
  for (const c of info.out) console.log('  ' + (c.sku ? '[' + c.sku + '] ' : '') + c.lines.join(' | '));
}

const dest = path.join(outDir(), 'jd-results.json');
fs.writeFileSync(dest, JSON.stringify(results, null, 2), 'utf8');
console.log('已写 ' + dest);
process.exit(0);
