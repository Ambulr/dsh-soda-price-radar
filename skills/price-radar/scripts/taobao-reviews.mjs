// taobao-reviews.mjs —— 淘宝/天猫详情页「用户评价」（好评率 + 标签 + 评论样本）
// 用法: node taobao-reviews.mjs <itemId> [滚动次数，默认 10]
// 前提：淘宝搜索结果页已打开（先跑 taobao-search.mjs）；从搜索页点卡片进入不触发风控。
import fs from 'node:fs';
import path from 'node:path';
import { launchEdge, connect, assertNotBlocked, outDir } from './browser-min.mjs';
import { readReviews } from './taobao-lib.mjs';
import { clickIntoDetail } from './taobao-open.mjs';

const [itemId, scrollArg] = process.argv.slice(2);
if (!itemId) { console.log('用法: node taobao-reviews.mjs <itemId> [滚动次数]（先跑 taobao-search.mjs）'); process.exit(1); }
const scrolls = Math.max(4, Math.min(30, parseInt(scrollArg, 10) || 10));

await launchEdge();
const b = await connect();
const ctx = b.contexts()[0];
const searchPage = ctx.pages().find((p) => (p.url() || '').includes('s.taobao.com'));
if (!searchPage) { console.log('没有淘宝搜索结果页：先跑 node taobao-search.mjs <关键词>'); process.exit(1); }
await searchPage.bringToFront().catch(() => {});

const page = await clickIntoDetail(searchPage, itemId);
if (!page) { console.log('当前搜索结果里没有 id=' + itemId + ' 的卡片'); process.exit(1); }
try { await assertNotBlocked(page); } catch (e) { console.log('⚠️ ' + e.message); process.exit(2); }

const info = await readReviews(page, scrolls);
console.log(JSON.stringify(info, null, 2));
if (info.abnormal) console.log('⚠️ 页面处于访问异常：换个入口或等几分钟再跑');
if (!info.hasCommentArea) console.log('⚠️ 没找到评价区：加大滚动次数再试');
// 18+ 条评论很长，console 会被截断，落一份文件给后续读
const dest = path.join(outDir(), 'taobao-reviews-' + itemId + '.json');
fs.writeFileSync(dest, JSON.stringify(info, null, 2), 'utf8');
console.log('已写 ' + dest);
process.exit(0);
