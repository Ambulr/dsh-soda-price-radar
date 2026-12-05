---
name: price-radar
description: 多平台购物比价（京东 / 淘宝 / 慢慢买）：查真实成交价、历史价格、好评差评，必要时加购。触发场景：用户贴商品图或链接、问「这个多少钱」「值不值」「历史最低多少」「帮我加购物车」。搜索列表价不是真价——那是默认型号的展示价，必须进详情页选对规格；报价格只认自营与官方旗舰店，第三方只作参考。
---

# 购物比价（京东 / 淘宝 / 慢慢买）

脚本在本 skill 目录的 `scripts/` 下，默认位置 `~/.dsh/skills/price-radar/scripts/`（Windows 是 `%USERPROFILE%\.dsh\skills\price-radar\scripts`）。先定位：

```powershell
$pr = Join-Path $env:USERPROFILE '.dsh\skills\price-radar\scripts'
```

## 三条铁律，先记住

**一、搜索列表价不是真价。** 京东、淘宝都一样：列表价是「默认型号 + 默认容量」的展示价，同一个详情页的「颜色/版本」维度里混着好几个型号（990 PRO / 990 EVO Plus / 990 / 9100 PRO / 联名礼盒），价格差几百。必须进详情页点对「型号 + 容量」两个维度，读到主价格元素才是成交价。

**二、报价格先确认渠道。** 只认「自营」和「品牌官方旗舰店」。第三方店、专营店、工包、拆机、OEM 白片、「99新」二手——一律单列出来，不能混进「官方价」里报。慢慢买这类行情站的历史价只作参考，**别把第三方店历史低价当官方价**。

**三、有头 + 慢一点。** 京东搜索页无头模式不渲染商品列表；淘宝有频控，连续访问详情页会弹「访问异常」。`browser-min.mjs` 默认有头启动；每次查询之间至少隔 30 秒，别连刷。

## 环境

- 脚本：本 skill 目录 `scripts/`
- 浏览器：Microsoft Edge + CDP（`browser-min.mjs` 自带，不依赖项目里的 browser 底座）
- 登录态：Edge 的 user-data-dir，默认 `~/.jd-profile`，`JD_PROFILE` 环境变量可改
- 依赖：Node ≥ 20、`playwright-core`（包根目录 `pnpm i` 装好）
- 登录检查：`jd-check` / `taobao-check` / `mmb-check`
- 风控：`browser-min.mjs` 的 `assertNotBlocked(page)` 会检测京东 `risk_handler` 与淘宝「访问异常」，触发即抛错；批量操作可用 `makeThrottle(ms)` 节流
- 全部坑的细则：本包 `README.md`

## 工具清单

| 平台 | 脚本 |
|---|---|
| 公共 | `browser-min`（Edge/CDP + 风控检测 + 节流）`selectors`（选择器集中）`jd-cart-lib` `taobao-lib` `taobao-open` `selfcheck`（改完脚本跑它自检） |
| 京东 | `jd-check` `jd-login` `jd-run` `jd-price` `jd-sku` `jd-cart` `jd-cart-check` `jd-cart-remove` `jd-reviews` |
| 淘宝/天猫 | `taobao-check` `taobao-login` `taobao-search` `taobao-price` `taobao-cart` `taobao-cart-remove` `taobao-reviews` |
| 慢慢买 | `mmb-check` `mmb-login` `mmb-history` |

## 测试

`tests/E2E-REPORT.md` 是 2026-12-06 的完整 E2E 结果（京东 10/10、淘宝 10/10、视口 800×600 与 1920×1080、resize 后恢复）。脚本：`e2e-jd.mjs`（京东购物车数量增减）、`e2e-taobao.mjs`（淘宝搜索→点卡片→加购→删除）、`e2e-resize.mjs`（窗口改动后修复）。批量跑京东时每个商品间隔 10 秒以上，否则触发滑块验证。

改完任何脚本，先跑 `node scripts/selfcheck.mjs`：查语法、僵尸选择器（selectors.mjs 里没人用的键）、旧路径残留、硬编码选择器。0 问题才算过。

## 京东

```powershell
node "$pr/jd-check.mjs"                                # 登录态
node "$pr/jd-login.mjs"                                # 不在就扫码（先杀掉旧 9222 实例）
node "$pr/jd-run.mjs" "三星 990 PRO 1TB"                # 搜索卡片（带 official 标记）
node "$pr/jd-price.mjs" 100045627653 "990 PRO" 2TB      # 详情页选规格读真价
node "$pr/jd-cart.mjs" 100045627653 "990 PRO" 2TB       # 加购（自动去购物车核对）
node "$pr/jd-cart-remove.mjs" "990 PRO"                 # 购物车减一件 / 删整行
node "$pr/jd-cart-check.mjs" "990 PRO"                  # 回读购物车
node "$pr/jd-reviews.mjs" 100045627653                  # 评价：好评率 + 标签 + 好评/差评样本（详情页展开，不走接口）
```

## 淘宝 / 天猫

```powershell
node "$pr/taobao-login.mjs"                             # 手机淘宝扫码
node "$pr/taobao-search.mjs" "三星 990 PRO 1TB"          # 搜索框模拟，带 itemId/skuId/official
node "$pr/taobao-price.mjs" 692376292316 5093218687452 "990PRO 2T"
node "$pr/taobao-cart.mjs" 692376292316 "990PRO 2T"     # 加购（点卡片进详情 + 购物车核对）
node "$pr/taobao-cart-remove.mjs" 692376292316           # 从购物车删除（勾选 → 删除 → 弹窗「删除」）
node "$pr/taobao-reviews.mjs" 692376292316               # 评价区（风控时不渲染）
```

淘宝的规矩：

- **搜索走搜索框模拟**（结果页顶部 `input[name=q]` 输入 + 回车），别直接拼 URL；首页搜索框有弹窗遮罩且回车不跳。
- **进详情页必须从搜索结果里「用真实鼠标点卡片」**（`taobao-open.mjs` 的 `clickIntoDetail`）——鼠标分步移动过去再点，卡片在新 tab 打开。**直接 `page.goto` 详情 URL 会触发「访问异常」**，价格区降级、规格区和评价区不渲染。这是 2026-12-06 实测出来的分水岭：同一个商品，goto 异常、点进去正常。
- 读价、评价、加购都基于「点进去的那个 tab」，脚本顺序是 `taobao-search` → `taobao-price` / `taobao-reviews` / `taobao-cart`（后三个都会自己找搜索结果页）。
- 滚动也要小步多次（`humanScroll`），别一次跳到底。
- 风控状态下**加购仍可点**，但只加默认规格；`taobao-cart` 加购后会自动去 `cart.taobao.com` 核对（商品在不在、什么规格、数量多少）——**以购物车页为准**，别信详情页 header 的数字。
- 删除走 `taobao-cart-remove`：勾选行内 checkbox → 点行内「删除」→ 弹窗 `.ant-modal` 里点「**删除**」（不是「确定」）→ 回读「全部商品(N)」。
- 淘宝价格有「优惠前 / 到手价」两层，能读到哪个报哪个，别把「起价」当成交价。

## 慢慢买

```powershell
node "$pr/mmb-login.mjs"                                # 微信扫码（查历史价必须登录）
node "$pr/mmb-history.mjs" "https://item.jd.com/100045627653.html"
```

输出：`source`（京东/天猫/淘宝）、`lowest`（N 个月最低价 + 日期）、`avg60`（60 天均价）、`deals`（近期到手价列表）。

慢慢买的规矩：

- **历史价必须登录**；没登录会弹 iframe，脚本会报 `needLogin`。
- 它只给「这个商品链接」的历史价，**不列店铺**——报「官方价」仍需回京东/淘宝详情页确认店铺类型。
- 慢慢买公开搜索的关键词参数有编码 bug（传「三星」会变成「涓夋槦」），**别依赖它的搜索页**，直接贴商品链接。
- 历史价图是 canvas，数据从页面文本解析（已解析好），别去读 canvas。

## 坑（都踩过）

1. **京东加购先用 `#add-to-cart`，别算坐标**（2026-11-30）：真按钮 id 是 `add-to-cart`，`page.locator('#add-to-cart').click()` 会自己滚到视口。坐标法翻过车：`cross_platform_card_btn_cart` 副本挂在视口 `y≈343`，坐标正好点中副本，页面不动。判据：先试 `#add-to-cart`，不在再退回坐标法。
2. **`browser.close()` 关不掉浏览器**（对 CDP 只断连不杀进程），用 `killEdge()`。
3. **京东「自营」筛选不严格**：混着「拍拍二手自营专区」和第三方高价套装。店铺名在卡片最后一行。
4. **京东按「价格」排序会混进二手**：一排 ¥688–728 的 1TB 全带「99新」，是拍拍二手，多为无 DRAM 入门盘。
5. **`thor` 在 ≠ 京东登录态有效**：搜索页可能 302 到 `passport.jd.com`，`bodyLen` 只剩 195。先看 URL 是不是登录页。
6. **淘宝详情页频控**：直接 goto 详情 URL 会弹「访问异常」（规格区、评价区不渲染）；**从搜索结果页点卡片进入就不会**。等冷却或手动刷新也能恢复。**别在脚本里 goto 详情页。**
7. **淘宝搜索卡片是外层 `<a class="doubleCardWrapperAdapt">`**，`id` / `skuId` 都在 href 里，卡片内层 `doubleCard` 里没有链接。
8. **淘宝首页搜索框不可靠**：有弹窗遮罩 `index_module_popMask`，回车不跳转；用结果页顶部搜索框。
9. **慢慢买搜索参数编码 bug**：关键词会被站点二次转码成乱码，搜不到结果；贴链接查历史价才靠谱。
10. **淘宝购物车删除的确认按钮是「删除」不是「确定」**：确认弹窗是 `.ant-modal`，按钮「取消 / 删除」。点不中会留一个 `.ant-modal-wrap` 挡着，后面所有点击都超时——脚本里先检查并关掉残留弹窗。
11. **京东评价别走 `club.jd.com` 接口**：会限频（连发几次返回空）。`jd-reviews` 改成详情页展开：滚到评价区 → 真实鼠标点「全部评价」（页面在 `#comment` 展开）→ 点「好评 / 差评」tab 读列表，实测稳定，还能拿到差评的规格和商家回复。
12. **京东购物车删除**：弹窗（`._dialog`）里的「删除商品 / 移入收藏」是带 hash 类名的 `<a>`（用 `[class*="dialogButton"]`），**没有取消键**——点遮罩 `[class*="dialogMask"]` 才关得掉；数量 >1 时点行内「-」减一件，别整行删光。购物车页加载慢，读之前 `waitForSelector`。
13. **京东数量 input 不一定带 `type` 属性**：`input[type="text"]` 可能匹配不到，要用 `querySelectorAll('input')` 再按 `i.type === 'text'` 过滤；读不到合法数量就停手（`jd-cart-remove` 里有这道防误删闸门）。
14. **京东加购看购物车，别信详情页 toast**：点了 `#add-to-cart` 后详情页常常什么提示都没有（signals 空），但加购其实生效了。`jd-cart` 现在会自动开 `cart.jd.com` 核对；另外同一 SKU 短时间内重复加购可能不增加数量（去重），要凑数量得换一件再加。
15. **好评数据可能刷量**（主人 2026-12-06 提醒）：好评率、标签、晒图都是商家可运营的（刷单/返现）。**只把好评率和标签当参考，判断好坏以差评为准**——特别是差评里的规格、时间、具体问题。标签全是正面词、样本评论全是短句、日期集中，都要当刷量信号；`taobao-reviews` / `jd-reviews` 输出里的 `suspect` 字段会自动列出这些可疑点。宁可说「样本不足」，也别把好评率当结论。

## 好价判断

- **必须带独立 DRAM**：硬盘盒 / USB 桥接里 HMB 不工作，无缓存盘等于自断一条腿。
- **比单位容量价**：同型号 2TB ÷ 2 跟 1TB 比，1TB 往往贵 30% 以上。
- **分清「需要」和「划算」**：用户只要存小文件，别推大容量。
- 闪存价格波动大，**报出去的价必须带日期和渠道**；历史最低价只说明「曾经有过」，不代表现在能买到。
