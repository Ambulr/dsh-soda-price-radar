# dsh-soda-price-radar · multi-platform shopping price radar

**English** | [中文](README.zh.md)

Lets an agent check real deal prices, price history and product reviews across **JD / Taobao (Tmall) / Manmanbuy**, and add items to the cart when needed.

> 2026-12-06: the former `jd-lookup` / `jd` were merged and renamed `price-radar`, with Taobao and Manmanbuy added.

## What it is, and what it is not

- **Is**: a set of scripts plus a handbook — open a detail page, pick the right spec, read the real price, check the historical low and final price, read good and bad reviews, add to cart.
- **Is not**: a scraper of search-listing prices. A listing price is the display price of the default model + default capacity; JD and Taobao behave the same way.

## Layout

```
skills/price-radar/
├── SKILL.md            ← the handbook the agent reads
└── scripts/
    ├── browser-min.mjs   Edge + CDP (launchEdge / connect / killEdge / assertNotBlocked / makeThrottle)
    ├── selectors.mjs     ★ every page selector lives here (a page redesign means editing one file)
    ├── selfcheck.mjs     ★ self-check: syntax / dead selectors / stale paths / hard-coded selectors
    ├── jd-cart-lib.mjs   shared JD cart operations (read rows / quantity / decrement / delete)
    ├── taobao-lib.mjs    shared Taobao operations (search / click a card / read cart / add / delete / reviews)
    ├── taobao-open.mjs   open a detail page by really clicking the card in the results page (the key to avoiding rate limits)
    ├── jd-check.mjs / taobao-check.mjs / mmb-check.mjs   login-state checks
    ├── jd-login.mjs / taobao-login.mjs / mmb-login.mjs   QR-code login
    ├── jd-run.mjs       JD search results
    ├── jd-price.mjs     JD detail page: pick the spec, read the real price
    ├── jd-sku.mjs       JD page-structure probe
    ├── jd-cart.mjs      add to the JD cart (then verifies in the cart)
    ├── jd-cart-check.mjs read the JD cart back
    ├── jd-cart-remove.mjs JD cart: remove one unit / delete a row
    ├── jd-reviews.mjs   JD reviews (expand on the detail page → good/bad review tabs)
    ├── taobao-search.mjs Taobao search (simulated typing in the search box)
    ├── taobao-price.mjs  Taobao detail page: read the price
    ├── taobao-cart.mjs   add to the Taobao cart
    ├── taobao-cart-remove.mjs Taobao cart delete
    ├── taobao-reviews.mjs Taobao review section
    ├── mmb-history.mjs   Manmanbuy price history
    ├── e2e-jd.mjs / e2e-taobao.mjs / e2e-resize.mjs   E2E tests
```

## Install

1. **Dependencies**: Node >= 20 and Microsoft Edge (Windows). The scripts depend only on `playwright-core`.
2. `pnpm i` at the package root (installs `playwright-core`).
3. Link `skills/price-radar` to `~/.dsh/skills/price-radar` (junction / symlink / copy).
4. **New sessions only**: DSH snapshots its skill list when a session starts.

## Login state

All three platforms share one Edge user-data-dir — `~/.jd-profile` by default, changeable with `JD_PROFILE`:

```powershell
$env:JD_PROFILE = 'D:\edge-profile'   # any empty directory; the scripts create Edge user data inside it (do not point this at your everyday Edge profile)
```

- **JD**: `jd-login.mjs` (QR code); `jd-check.mjs` checks `thor / pt_key / pt_pin`.
- **Taobao**: `taobao-login.mjs` — scan with the mobile Taobao app (a logged-in cookie carries `_tb_token_` and `cookie2`).
- **Manmanbuy**: `mmb-login.mjs` — scan with WeChat. **Price history requires a login.**

## Usage

```powershell
$pr = Join-Path $env:USERPROFILE '.dsh\skills\price-radar\scripts'

# JD
node "$pr/jd-check.mjs"
node "$pr/jd-run.mjs" "Samsung 990 PRO 1TB"
node "$pr/jd-price.mjs" 100045627653 "990 PRO" 2TB
node "$pr/jd-cart.mjs" 100045627653 "990 PRO" 2TB
node "$pr/jd-reviews.mjs" 100045627653

# Taobao
node "$pr/taobao-search.mjs" "Samsung 990 PRO 1TB"
node "$pr/taobao-price.mjs" 692376292316 5093218687452 "990PRO 2T"
node "$pr/taobao-cart.mjs" 692376292316 "990PRO 2T"
node "$pr/taobao-reviews.mjs" 692376292316

# Manmanbuy
node "$pr/mmb-history.mjs" "https://item.jd.com/100045627653.html"
```

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `JD_PROFILE` | `~/.jd-profile` | Edge user-data-dir (all three logins live here) |
| `JD_CDP_PORT` | `9222` | CDP port |
| `JD_EDGE_PATH` | auto-detected | Path to `msedge.exe` |
| `JD_OUT` | `%TEMP%\price-radar` | Directory for screenshots / JSON output |

## Pitfalls

1. **A listing price is not the real price** (JD and Taobao alike): you must open the detail page and click the exact model + capacity.
2. **Add to the JD cart through `#add-to-cart` first** — coordinate-based clicking has gone wrong on a `cross_platform_card_btn_cart` clone.
3. **`browser.close()` does not close the browser**: use `killEdge()` (it only kills the Edge process with `remote-debugging-port=9222`).
4. **JD's "self-run" filter is not strict**: it mixes in "Paipai second-hand self-run" shops; the shop name is on the last line of the card.
5. **JD price sorting mixes in second-hand goods**: 1TB drives at ¥688–728 with "99 new" are Paipai listings — usually entry-level DRAM-less drives.
6. **`thor` present ≠ a valid JD login**: if the search page 302s to passport, you are logged out.
7. **Taobao rate limiting**: refreshing a detail page repeatedly triggers "访问异常" and the spec/review sections stop rendering; **entering by clicking a card on the search results page does not** (`taobao-open.mjs`) — do not `goto` the detail URL. Keep each query at least 30 seconds apart.
8. **Taobao search-card links live in an outer `<a class="doubleCardWrapperAdapt">`**; `id` / `skuId` are in the href.
9. **The Taobao homepage search box is unreliable**: there is an overlay and Enter does not navigate; use `input[name=q]` at the top of the results page.
10. **On a rate-limited Taobao page, add-to-cart only adds the default spec**; the cart counter increments only after a refresh.
11. **Manmanbuy price history requires a login**, and it only gives per-product history, not per-shop.
12. **Manmanbuy's search parameters have an encoding bug**: keywords come out mangled — do not rely on its search page.
13. **Do not use JD's review API**: `club.jd.com` rate-limits; use `jd-reviews` (expand on the detail page → "all reviews" → good/bad tabs), which measured stable.
14. **JD cart delete dialog**: the button is an `<a>` with a hashed class (`[class*="dialogButton"]`), there is no cancel key — click the overlay to close; when quantity > 1, decrement instead of deleting the row.
15. **Good reviews can be bought** (reminder from the owner, 2026-12-06): the positive rate, tags and photos are all marketable, so judge by the bad reviews. The `suspect` field in `taobao-reviews` / `jd-reviews` output lists suspicious signals (all-positive tags, very short sample reviews, identical dates, positive rate ≥ 99.5%).

## Page-structure cheat sheet

**JD**
- Search card: `[class*="goodsCardWrapper"]`, skuId in `data-sku`; the shop name is on the card's last line
- Detail: price `.product-price--main`; strike-through price `.product-price--gray-line-through`; specs `.specification-item-sku`
- Review API: `https://club.jd.com/comment/productPageComments.action?productId=<sku>&score=3|2|1&page=0` — open in a browser and read `document.body.textContent` (the JSON viewer's innerText is line numbers)

**Taobao / Tmall**
- Search card: outer `a[class*="doubleCardWrapper"]`, href carries `id` / `skuId`; price `[class*="priceInt--"] + [class*="priceFloat--"]`; shop `[class*="shopNameText--"]`
- Detail: price `[class*="beltPrice"]` / `[class*="highlightPrice"]` / `[class*="priceWrap"]`; specs `[class*="skuValueWrap"] [class*="skuItem"]`; add to cart `button:has-text("加入购物车")`
- Rate-limit copy: `访问异常提示` / `系统检测到当前访问存在异常`

**Manmanbuy**
- Price history: `https://tool.manmanbuy.com/HistoryLowest.aspx` → fill `#historykey` with the link → click `#searchHistory`
- Result text: `N个月历史最低：<price>(<date>)`, `60天均价：<price>`, `<date> 到手价：￥<price>`
- Login: `https://home.manmanbuy.com/dist/login.html` (WeChat QR)

## Data directory

Screenshots and JSON output go to `price-radar/` under the system temp directory by default; `JD_OUT` overrides it. Logins for all three platforms sit in the Edge user-data-dir that `JD_PROFILE` points at — **do not commit or share it**; every machine needs its own scan.

## Other projects by the author

- [dsh-soda-todo-nag](https://github.com/Ambulr/dsh-soda-todo-nag) — a todo-discipline guard for DeepSeek Harness
- [dsh-soda-authoring](https://github.com/Ambulr/dsh-soda-authoring) — a handbook for writing DSH skills and plugins
- [soda-memory-seed](https://github.com/Ambulr/soda-memory-seed) — a memory framework for AI agents

## License

MIT
