// taobao-open.mjs —— 从淘宝搜索结果页「真实鼠标点击」卡片进入详情页
// 为什么：直接 goto 详情 URL 会触发风控（访问异常），从搜索页点进去不会。
// 用法：const detail = await clickIntoDetail(page, itemId);  // page 必须是 s.taobao.com 结果页
import { TB } from './selectors.mjs';

export async function clickIntoDetail(page, itemId) {
  const card = await page.evaluate(({ id, sel }) => {
    const as = [...document.querySelectorAll(sel)];
    const pick = as.find((a) => (a.getAttribute('href') || '').includes('id=' + id));
    if (!pick) return null;
    pick.scrollIntoView({ block: 'center' });
    const r = pick.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  }, { id: itemId, sel: TB.searchCard });
  if (!card) return null;

  // 分步鼠标轨迹，别瞬移
  await page.mouse.move(card.x - 240, card.y - 160, { steps: 18 });
  await page.waitForTimeout(400);
  await page.mouse.move(card.x - 40, card.y - 20, { steps: 12 });
  await page.waitForTimeout(300);
  await page.mouse.move(card.x, card.y, { steps: 6 });
  await page.waitForTimeout(300);

  const newTab = page.context().waitForEvent('page', { timeout: 15000 }).catch(() => null);
  await page.mouse.click(card.x, card.y);
  const np = await newTab;
  const detail = np || page;
  await detail.waitForLoadState('domcontentloaded').catch(() => {});
  await detail.waitForTimeout(9000);
  await detail.bringToFront().catch(() => {});
  return detail;
}

// 真人式滚动：小步多次，别一次跳到底
export async function humanScroll(page, steps = 8, dy = 900, pause = 550) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(pause);
  }
}
