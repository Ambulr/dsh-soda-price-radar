// taobao-lib.mjs —— 淘宝公共操作（搜索/点卡片进详情/读购物车/加购/删除/读评价）
// 依赖 taobao-open.mjs 的 clickIntoDetail（真实鼠标点卡片，绕开风控）
import { TB } from './selectors.mjs';
import { clickIntoDetail, humanScroll } from './taobao-open.mjs';

export async function openCart(page) {
  await page.goto(TB.cartUrl, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await page.waitForSelector(TB.cartRow, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(8000);
}

export async function readCart(page) {
  const r = await page.evaluate(
    ({ rowSel, qtySel }) => ({
      text: document.body.innerText,
      rows: [...document.querySelectorAll(rowSel)].map((row) => {
        const i = row.querySelector(qtySel);
        return {
          title: (row.innerText || '').replace(/\s+/g, ' ').slice(0, 80),
          qty: i ? i.value : '',
          itemId: ((row.querySelector('a[href*="item.taobao.com"], a[href*="detail.tmall.com"]') || {}).href || '').match(/id=(\d{5,})/)?.[1] || '',
        };
      }),
    }),
    { rowSel: TB.cartRow, qtySel: TB.cartQtyInput }
  );
  return { total: (r.text.match(TB.cartCountRe) || [])[1] || '', rows: r.rows };
}

export async function search(page, kw) {
  if (!(page.url() || '').includes('s.taobao.com')) {
    await page.goto(TB.searchUrl, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(4000);
  }
  const box = page.locator(TB.searchBox).first();
  if (await box.count()) {
    await box.fill(kw);
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(400);
    await box.press('Enter');
  }
  await page.waitForTimeout(9000);
}

export async function clickInto(page, itemId) {
  return clickIntoDetail(page, itemId);
}

export async function addToCart(detail) {
  const btn = detail.locator(TB.addToCart).first();
  if (!(await btn.count())) return false;
  await btn.click({ timeout: 8000 }).catch(() => {});
  await detail.waitForTimeout(5000);
  return true;
}

export async function deleteItem(page, itemId) {
  const row = page.locator(TB.cartRow).filter({ has: page.locator(`a[href*="id=${itemId}"]`) }).first();
  if (!(await row.count())) return { ok: false, reason: '购物车没这行' };
  const cb = row.locator(TB.cartCheckbox).first();
  if (await cb.count()) await cb.check({ force: true, timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const del = row.locator(TB.cartRowDelete).filter({ hasText: /^删除$/ }).first();
  if (await del.count()) {
    await del.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(2500);
  }
  const modal = page.locator(TB.cartModal).last();
  if (await modal.count()) {
    const btn = modal.locator('button').filter({ hasText: /^(删除|确定)$/ }).last();
    if (await btn.count()) {
      await btn.click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(4000);
    }
  }
  return { ok: true };
}

// 好评可能刷量：从数据形态给「可疑度」提示，别让agent单看好评率下结论
function judgeSuspect(r) {
  const s = [];
  const rate = Number((String(r.goodRate).match(/([\d.]+)%/) || [])[1] || 0);
  if (rate >= 99.5) s.push('好评率 ≥99.5%，几乎无差评');
  const badWords = /差|难用|退货|假|坑|骗|质量不行|缩水|翻车/;
  if (r.tags.length >= 5 && !r.tags.some((x) => badWords.test(x))) s.push('标签全是正面词，没有负面标签');
  const short = r.comments.filter((c) => (c.text || '').length < 12).length;
  if (r.comments.length >= 3 && short / r.comments.length > 0.6) s.push('样本评论大多很短，像凑单好评');
  const dates = r.comments.map((c) => c.date).filter(Boolean);
  if (dates.length >= 3 && new Set(dates).size === 1) s.push('样本评论日期完全相同');
  return s;
}

// 评价区（innerText 切片）：滚到评价区 → 点「查看全部评价」展开 → 再滚 → 读好评率/标签/评论
export async function readReviews(detail, scrolls = 10) {
  await humanScroll(detail, scrolls, 900, 600);
  await detail.waitForTimeout(2500);

  // 点「查看全部评价」展开弹层（首屏只有几条，展开后内容翻倍；2026-12-06 实测）
  const expand = detail.locator(TB.showAllReviews).filter({ hasText: /查看全部评价|全部评价/ }).first();
  if (await expand.count()) {
    await expand.scrollIntoViewIfNeeded().catch(() => {});
    await detail.waitForTimeout(800);
    await expand.click({ timeout: 6000 }).catch(() => {});
    await detail.waitForTimeout(4000);
    await humanScroll(detail, 4, 800, 500);
    await detail.waitForTimeout(1500);
  }

  const raw = await detail.evaluate(
    ({ start, end, itemSel }) => {
      const t = document.body.innerText.replace(/\s+/g, ' ');
      const i = t.indexOf(start);
      const j = t.indexOf(end);
      const seg = i >= 0 ? t.slice(i + start.length, j > i ? j : i + 3000) : '';
      const rateIdx = seg.indexOf('好评率');
      const tagZone = rateIdx >= 0 ? seg.slice(rateIdx).split(/\d{4}-\d{2}-\d{2}/)[0] : '';
      const tags = (tagZone.match(/[\u4e00-\u9fa5]{2,8}\s?\d{1,5}/g) || []).filter((x) => !/年|月|日/.test(x)).slice(0, 15);

      // 优先按 DOM 容器取（展开弹层里每条评论一个容器），结构比文本切片稳
      const comments = [];
      for (const el of document.querySelectorAll(itemSel)) {
        const txt = (el.innerText || '').replace(/\s+/g, ' ').trim();
        if (txt.length < 10) continue;
        const dm = txt.match(/(\d{4}年\d{1,2}月\d{1,2}日|\d{4}-\d{2}-\d{2})/);
        if (!dm) continue;
        const date = dm[1];
        const before = txt.slice(0, dm.index).trim();
        let after = txt.slice(dm.index + date.length).trim().replace(/^已购[：:]\s*/, '');
        let spec = '';
        let body = after;
        const sm = after.match(/^([\u4e00-\u9fa5A-Za-z0-9*×x\s]{1,25}?)\s+\d{1,2}\s+\d{1,2}\s+([\s\S]+)$/);
        if (sm) {
          spec = sm[1].trim();
          body = sm[2].trim();
        }
        comments.push({ user: before.slice(-12) || '匿名', date, spec, text: body.slice(0, 220) });
        if (comments.length >= 20) break;
      }

      // 回退：DOM 没取到时用文本切片正则
      if (!comments.length) {
        const re = /([\u4e00-\u9fa5A-Za-z0-9_·]{2,12})\s+(\d{4}-\d{2}-\d{2})\s+([\s\S]{10,260}?)(?=\s*[\u4e00-\u9fa5A-Za-z0-9_·]{2,12}\s+\d{4}-\d{2}-\d{2}|$)/g;
        let m;
        while ((m = re.exec(seg)) !== null && comments.length < 10) {
          comments.push({ user: m[1], date: m[2], spec: '', text: m[3].replace(/\s+/g, ' ').trim().slice(0, 180) });
        }
      }

      // 首屏和弹层里会出现同一条评论，按正文前 30 字去重
      const uniq = [];
      const seen = new Set();
      for (const c of comments) {
        const k = c.text.slice(0, 30);
        if (seen.has(k)) continue;
        seen.add(k);
        uniq.push(c);
      }

      return {
        abnormal: /访问异常/.test(t),
        goodRate: (t.match(/好评率\s*([\d.]+)%/) || [])[0] || '',
        commentTotal: (t.match(/用户评价[·\s]*([\d.]+万?\+?)/) || [])[1] || '',
        tags,
        comments: uniq,
        hasCommentArea: /用户评价|买家评价/.test(t),
      };
    },
    { start: TB.commentSegStart, end: TB.commentSegEnd, itemSel: TB.commentItem }
  );
  return { ...raw, suspect: judgeSuspect(raw) };
}
