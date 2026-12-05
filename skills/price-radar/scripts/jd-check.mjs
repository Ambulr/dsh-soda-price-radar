// jd-check.mjs —— 确认京东登录态（不关浏览器）
import { connect } from './browser-min.mjs';

const b = await connect();
const ctx = b.contexts()[0];
const cookies = await ctx.cookies('https://www.jd.com').catch(() => []);
const names = cookies.map((c) => c.name);
const marks = ['thor', 'pt_key', 'pt_pin'].filter((n) => names.includes(n));
console.log('jd.com cookie 条数:', cookies.length);
console.log('登录标记:', marks.length ? marks.join(',') : '无');
console.log('页面:');
for (const p of ctx.pages()) console.log(' -', p.url());
process.exit(0);
