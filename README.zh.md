# dsh-soda-price-radar · 多平台购物比价

[English](README.md) | **中文**

让 agent 在**京东 / 淘宝（天猫）/ 慢慢买**之间查真实成交价、历史价格、商品评价，必要时加购。

> 2026-12-06：原 `jd-lookup` / `jd` 合并后改名 `price-radar`，加上淘宝与慢慢买。

## 它是什么 / 不是什么

- **是**：进详情页选对规格读真价、查历史最低价与到手价、抓好评差评、加购的脚本集与说明书。
- **不是**：搜索列表价的搬运工。列表价是「默认型号 + 默认容量」的展示价，京东淘宝都一样。

## 目录

```
skills/price-radar/
├── SKILL.md            ← agent 读的说明书
└── scripts/
    ├── browser-min.mjs   Edge + CDP（launchEdge / connect / killEdge / assertNotBlocked / makeThrottle）
    ├── selectors.mjs     ★ 所有页面选择器集中在这里（页面改版只改这一处）
    ├── selfcheck.mjs     ★ 自检：语法 / 僵尸选择器 / 旧路径 / 硬编码选择器
    ├── jd-cart-lib.mjs   京东购物车公共操作（读行/数量/减件/删行）
    ├── taobao-lib.mjs    淘宝公共操作（搜索/点卡片/读购物车/加购/删除/评价）
    ├── taobao-open.mjs   从搜索结果页真实鼠标点卡片进详情（绕风控的关键）
    ├── jd-check.mjs / taobao-check.mjs / mmb-check.mjs   登录态检查
    ├── jd-login.mjs / taobao-login.mjs / mmb-login.mjs   扫码登录
    ├── jd-run.mjs       京东搜索列表
    ├── jd-price.mjs     京东详情页选规格读真价
    ├── jd-sku.mjs       京东页面结构探查
    ├── jd-cart.mjs      京东加购（自动去购物车核对）
    ├── jd-cart-check.mjs 京东购物车回读
    ├── jd-cart-remove.mjs 京东购物车减一件/删行
    ├── jd-reviews.mjs   京东评价（详情页展开 → 好评/差评 tab）
    ├── taobao-search.mjs 淘宝搜索（搜索框模拟）
    ├── taobao-price.mjs  淘宝详情页读价
    ├── taobao-cart.mjs   淘宝加购
    ├── taobao-cart-remove.mjs 淘宝购物车删除
    ├── taobao-reviews.mjs 淘宝评价区
    ├── mmb-history.mjs   慢慢买历史价
    ├── e2e-jd.mjs / e2e-taobao.mjs / e2e-resize.mjs   E2E 测试
```

## 安装

1. **依赖**：Node ≥ 20、Microsoft Edge（Windows）。脚本只依赖 `playwright-core`。
2. `pnpm i`（包根目录，装 `playwright-core`）。
3. 把 `skills/price-radar` 链到 `~/.dsh/skills/price-radar`（junction / 软链 / 复制）。
4. **新会话才生效**：DSH 的 skill 列表在会话启动时快照。

## 登录态

三个平台共用同一个 Edge user-data-dir，默认 `~/.jd-profile`，`JD_PROFILE` 可改：

```powershell
$env:JD_PROFILE = 'D:\edge-profile'   # 随便一个空目录，脚本会在里面建 Edge 用户数据（别指向日常 Edge 的 profile）
```

- **京东**：`jd-login.mjs` 扫码；`jd-check.mjs` 查 `thor / pt_key / pt_pin`。
- **淘宝**：`taobao-login.mjs` 手机淘宝扫码（登录后的 cookie 里有 `_tb_token_`、`cookie2`）。
- **慢慢买**：`mmb-login.mjs` 微信扫码。**查历史价必须登录**。

## 用法

```powershell
$pr = Join-Path $env:USERPROFILE '.dsh\skills\price-radar\scripts'

# 京东
node "$pr/jd-check.mjs"
node "$pr/jd-run.mjs" "三星 990 PRO 1TB"
node "$pr/jd-price.mjs" 100045627653 "990 PRO" 2TB
node "$pr/jd-cart.mjs" 100045627653 "990 PRO" 2TB
node "$pr/jd-reviews.mjs" 100045627653

# 淘宝
node "$pr/taobao-search.mjs" "三星 990 PRO 1TB"
node "$pr/taobao-price.mjs" 692376292316 5093218687452 "990PRO 2T"
node "$pr/taobao-cart.mjs" 692376292316 "990PRO 2T"
node "$pr/taobao-reviews.mjs" 692376292316

# 慢慢买
node "$pr/mmb-history.mjs" "https://item.jd.com/100045627653.html"
```

## 环境变量

| 变量 | 默认 | 作用 |
|---|---|---|
| `JD_PROFILE` | `~/.jd-profile` | Edge user-data-dir（三个平台的登录态都在这里） |
| `JD_CDP_PORT` | `9222` | CDP 端口 |
| `JD_EDGE_PATH` | 自动找 | `msedge.exe` 路径 |
| `JD_OUT` | `%TEMP%\price-radar` | 截图 / JSON 输出目录 |

## 坑

1. **列表价不是真价**（京东 / 淘宝通用）：必须进详情页点对型号 + 容量。
2. **京东加购先用 `#add-to-cart`**，坐标法在 `cross_platform_card_btn_cart` 副本上翻过车。
3. **`browser.close()` 关不掉浏览器**：用 `killEdge()`（只杀 `remote-debugging-port=9222` 的 Edge）。
4. **京东「自营」筛选不严格**：混「拍拍二手自营专区」；店铺名在卡片最后一行。
5. **京东按价格排序混二手**：¥688–728 的 1TB 带「99新」，是拍拍；多为无 DRAM 入门盘。
6. **`thor` 在 ≠ 京东登录态有效**：搜索页 302 到 passport 就是没登录。
7. **淘宝频控**：详情页连刷会弹「访问异常」，规格区 / 评价区不渲染；**从搜索结果页点卡片进入就不会**（`taobao-open.mjs`），别 goto 详情 URL。每次查询隔 30 秒以上。
8. **淘宝搜索卡片链接在外层 `<a class="doubleCardWrapperAdapt">`**，`id` / `skuId` 在 href 里。
9. **淘宝首页搜索框不靠谱**：有弹窗遮罩、回车不跳；用结果页顶部 `input[name=q]`。
10. **淘宝加购在风控页只加默认规格**；购物车计数刷新后才 +1。
11. **慢慢买历史价必须登录**；它只给单商品历史价，不列店铺。
12. **慢慢买搜索参数编码有 bug**：关键词会被转成乱码，别依赖它的搜索页。
13. **京东评价别走接口**：`club.jd.com` 会限频；用 `jd-reviews`（详情页展开 → 点「全部评价」→ 好评/差评 tab），实测稳定。
14. **京东购物车删除弹窗**：按钮是带 hash 类名的 `<a>`（`[class*="dialogButton"]`），没有取消键，点遮罩关；数量 >1 时减数量别删行。
15. **好评可能刷量**（2026-12-06 主人提醒）：好评率 / 标签 / 晒图都可运营，判断以差评为准。`taobao-reviews` / `jd-reviews` 输出里的 `suspect` 字段会列出可疑信号（标签全正面、样本评论过短、日期相同、好评率 ≥99.5%）。

## 页面结构速查

**京东**
- 搜索卡片：`[class*="goodsCardWrapper"]`，skuId 在 `data-sku`；店铺名在卡片最后一行
- 详情：成交价 `.product-price--main`；划线价 `.product-price--gray-line-through`；规格 `.specification-item-sku`
- 评价接口：`https://club.jd.com/comment/productPageComments.action?productId=<sku>&score=3|2|1&page=0`，浏览器打开读 `document.body.textContent`（JSON viewer 的 innerText 是行号）

**淘宝 / 天猫**
- 搜索卡片：外层 `a[class*="doubleCardWrapper"]`，href 带 `id` / `skuId`；价格 `[class*="priceInt--"] + [class*="priceFloat--"]`；店铺 `[class*="shopNameText--"]`
- 详情：价格 `[class*="beltPrice"]` / `[class*="highlightPrice"]` / `[class*="priceWrap"]`；规格 `[class*="skuValueWrap"] [class*="skuItem"]`；加购 `button:has-text("加入购物车")`
- 频控文案：`访问异常提示` / `系统检测到当前访问存在异常`

**慢慢买**
- 历史价：`https://tool.manmanbuy.com/HistoryLowest.aspx` → `#historykey` 填链接 → `#searchHistory` 点查询
- 结果文本：`N个月历史最低：<价格>(<日期>)`、`60天均价：<价格>`、`<日期> 到手价：￥<价格>`
- 登录：`https://home.manmanbuy.com/dist/login.html`（微信扫码）

## 数据目录

截图与 JSON 输出默认写到系统临时目录下的 `price-radar/`，`JD_OUT` 可改。三个平台的登录态都保存在 `JD_PROFILE` 指向的 Edge user-data-dir 里，**不要提交、不要分享**，换台机器要各扫一次。
