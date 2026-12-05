// jd-cart-lib.mjs —— 京东购物车公共操作（读行/数量/勾选/减件/删行/关弹窗）
// 用法：jd-cart / jd-cart-check / jd-cart-remove / e2e-jd / e2e-resize 都从这里取
import { JD } from './selectors.mjs';

export async function openCart(page) {
  await page.goto(JD.cartUrl, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await page.waitForSelector(JD.cartRow, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(2500);
}

export async function readCart(page) {
  const r = await page.evaluate(
    ({ rowSel, qtySel }) => ({
      text: document.body.innerText,
      rows: [...document.querySelectorAll(rowSel)].map((row) => {
        const qtyInput = [...row.querySelectorAll(qtySel)].filter((i) => i.type === 'text')[0];
        return {
          title: (row.innerText || '').replace(/\s+/g, ' ').slice(0, 80),
          qty: qtyInput ? qtyInput.value : '',
          sku: ((row.querySelector('a[href*="item.jd.com"]') || {}).href || '').match(/item\.jd\.com\/(\d+)/)?.[1] || '',
        };
      }),
    }),
    { rowSel: JD.cartRow, qtySel: JD.cartQtyInput }
  );
  return { total: (r.text.match(JD.cartCountRe) || [])[1] || '', rows: r.rows };
}

export async function findRow(page, keyword) {
  return page.locator(JD.cartRow).filter({ hasText: keyword }).first();
}

// 数量读不到合法值返回 0（调用方据此停手，别猜）
export async function readQty(row) {
  return await row.evaluate((el, qtySel) => {
    const inputs = [...el.querySelectorAll(qtySel)].filter((i) => i.type === 'text');
    for (const i of inputs) {
      const v = (i.value || '').trim();
      if (/^\d+$/.test(v) && Number(v) > 0) return Number(v);
    }
    return 0;
  }, JD.cartQtyInput);
}

export async function closeStaleDialog(page) {
  const mask = page.locator(JD.cartDialogMask).first();
  if (await mask.count()) {
    await mask.click({ timeout: 3000, position: { x: 10, y: 10 } }).catch(() => {});
    await page.waitForTimeout(1200);
  }
}

// 点行内「-」减一件
export async function minusOne(row) {
  const btn = row.locator('button').first();
  if (!(await btn.count())) return false;
  await btn.click({ timeout: 5000 }).catch(() => {});
  return true;
}

// 勾选 + 行内删除 + 弹窗确认
export async function deleteRow(page, row) {
  const cb = row.locator(JD.cartCheckbox).first();
  if (await cb.count()) await cb.check({ force: true, timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const del = row.locator('a').filter({ hasText: new RegExp('^' + JD.cartDeleteText + '$') }).first();
  if (!(await del.count())) return { ok: false, reason: '没有行内删除按钮' };
  await del.click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(3000);
  const dlg = page.locator(JD.cartDialog);
  if (await dlg.count()) {
    const btn = dlg.locator(JD.cartDialogButton).filter({ hasText: '删除商品' }).first();
    if (await btn.count()) {
      await btn.click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(4000);
    } else {
      return { ok: false, reason: '弹窗没有「删除商品」' };
    }
  }
  return { ok: true };
}
