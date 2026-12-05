// dsh-soda-price-radar —— 这个 bundle 只提供 skill，Host 侧不做事。
// 为什么还要 index.js：bundle 需要一个能加载的 Host 入口；
// 真正的内容在 skills/price-radar/SKILL.md 与同目录 scripts/ 里，由 agent 按需加载。
export const name = 'dsh-soda-price-radar'
export const inject = []

export function apply() {
  // 故意留空：没有常驻逻辑，没有工具，没有监听。
}
