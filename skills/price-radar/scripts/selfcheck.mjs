// selfcheck.mjs —— price-radar 项目自检：语法 / 选择器引用 / 旧路径 / 硬编码选择器
// 用法: node selfcheck.mjs        （0 = 全过，1 = 有问题）
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const problems = [];

// 1. 语法检查
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs'));
for (const f of files) {
  try {
    execFileSync(process.execPath, ['--check', path.join(dir, f)], { stdio: 'pipe' });
  } catch (e) {
    problems.push(['语法', f, (e.stderr?.toString() || e.message).slice(0, 200)]);
  }
}

// 2. 选择器引用：selectors.mjs 里每个键应至少被一个脚本用到
const selSrc = fs.readFileSync(path.join(dir, 'selectors.mjs'), 'utf8');
const groups = [...selSrc.matchAll(/export const (JD|TB|MMB) = \{([\s\S]*?)\n\};/g)];
const keys = [];
for (const g of groups) {
  const ks = [...g[2].matchAll(/^\s{2}(\w+):/gm)].map((m) => m[1]);
  for (const k of ks) keys.push({ group: g[1], key: k });
}
const others = files.filter((f) => f !== 'selectors.mjs' && f !== 'selfcheck.mjs').map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);
for (const { group, key } of keys) {
  const used = others.some(([, src]) => new RegExp(`\\b${group}\\.${key}\\b`).test(src));
  if (!used) problems.push(['僵尸选择器', `${group}.${key}`, '没有任何脚本引用（页面改版后可能已失效）']);
}

// 3. 旧路径残留
for (const [f, src] of others) {
  if (/jd-lookup|G:\\/.test(src)) problems.push(['旧路径', f, '含 jd-lookup 或 G: 盘路径']);
}

// 4. 硬编码选择器（应该只有 selectors.mjs 里出现 [class*= ）
for (const [f, src] of others) {
  const n = [...src.matchAll(/\[class\*=/g)].length;
  if (n) problems.push(['硬编码选择器', f, `${n} 处 [class*=，应进 selectors.mjs`]);
}

console.log(`检查 ${files.length} 个脚本，${keys.length} 个选择器键`);
if (!problems.length) {
  console.log('✅ 没有问题');
  process.exit(0);
}
console.log(`⚠️ ${problems.length} 个问题：`);
for (const [type, file, msg] of problems) console.log(`  [${type}] ${file}: ${msg}`);
process.exit(1);
