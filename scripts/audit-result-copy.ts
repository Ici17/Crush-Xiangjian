/**
 * audit-result-copy.ts —— 结果页「人格文案塌缩」门禁（第 16 个 audit）
 *
 * 背景（2026-12-20 用户实测）：解锁版完整页里，换了几个人格仍读到一样的句子。
 * 根因不是映射错，而是三处模板只换一个变量：解析金句 16/16、用香哲学 16/16、
 * 专属记忆 12/16 共用同一骨架；用户感知就是「文案没跟着人格变」。
 *
 * 本门禁只守**人格文案**（不守香水自身的 quote —— 同一支香跨人格共用同一句事实是合理的）：
 *   A. 16 人格逐字段不得完全重复
 *   B. 去掉人格变量后，同一骨架不得铺到 ≥3 个人格
 *   C. 合规硬词不得出现在新增文案里
 */
import { PERSONALITIES, getPersonality, getParseQuote, getUsagePhilosophy, getUsageGuide, getHiddenFace, getRecommendations } from "@/lib/personalities";
import { getMemoryScene, getMemorySceneFallback } from "@/lib/memoryScenes";

let pass = 0;
let fail = 0;
const ok = (m: string) => { pass++; console.log(`  ✅ ${m}`); };
const no = (m: string) => { fail++; console.log(`  ❌ ${m}`); };

const names = PERSONALITIES.map((p) => p.name);
const BANNED = ['转运', '改命', '招桃花', '灵验', '命中注定', '缘分', '灵魂伴侣', '天作之合', '非你不可', '治愈'];
const norm = (s: string) => s.replace(/[，。！？、；：""''（）()\s·—…《》「」]/g, '').toLowerCase();

type Row = Record<string, string>;
const rows: Row[] = names.map((name) => {
  const p = getPersonality(name);
  const trait = p.direction.includes('（') ? p.direction.split('（')[0] : p.direction;
  const recs = getRecommendations(name);
  const sig = recs.find((r) => r.role === 'signature') ?? recs[0];
  return {
    name,
    parseQuote: getParseQuote(name),
    philosophy: getUsagePhilosophy(name),
    memory: sig ? getMemoryScene(name, sig).description : '',
    memoryFallback: getMemorySceneFallback(name).description,
    alone: getUsageGuide(name)[0]?.text ?? '',
    hiddenFace: getHiddenFace(name).content,
    trait,
    tagline: p.tagline,
    description: p.description,
    direction: p.direction,
  };
});

function exactDuplicates(field: string): string[][] {
  const groups = new Map<string, string[]>();
  for (const r of rows) {
    const v = r[field];
    if (!v) continue;
    groups.set(norm(v), [...(groups.get(norm(v)) ?? []), r.name]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

function skeletonGroups(field: string): string[][] {
  const groups = new Map<string, string[]>();
  for (const r of rows) {
    let v = r[field];
    for (const key of ['name', 'trait', 'tagline', 'description', 'direction'] as const) {
      if (r[key]) v = v.split(r[key]).join('§');
    }
    const sk = norm(v);
    if (!sk) continue;
    groups.set(sk, [...(groups.get(sk) ?? []), r.name]);
  }
  return [...groups.values()].filter((g) => g.length >= 3);
}

console.log('【结果页人格文案：完全重复】');
for (const field of ['parseQuote', 'philosophy', 'memory', 'memoryFallback', 'alone'] as const) {
  const dup = exactDuplicates(field);
  if (dup.length) no(`${field} 出现完全重复：${dup.map((g) => g.join('/')).join(' ; ')}`);
  else ok(`${field} 16 人格互不重复`);
}

console.log('\n【结果页人格文案：同模板塌缩（≥3 人格）】');
for (const field of ['parseQuote', 'philosophy', 'memory', 'memoryFallback', 'alone'] as const) {
  const groups = skeletonGroups(field);
  if (groups.length) no(`${field} 仍有共用骨架：${groups.map((g) => `${g.length}人`).join(' ; ')}`);
  else ok(`${field} 无跨人格共用骨架`);
}

console.log('\n【新增文案合规】');
for (const field of ['parseQuote', 'philosophy', 'memory', 'memoryFallback', 'alone'] as const) {
  const hit = rows.flatMap((r) => BANNED.filter((w) => r[field].includes(w)).map((w) => `${r.name}:${w}`));
  if (hit.length) no(`${field} 命中硬词：${hit.join(' ')}`);
  else ok(`${field} 未命中品牌硬词`);
}

console.log('\n【同一人格不同模块之间不得出现长句重复】');
function sharedLong(a: string, b: string, n = 12): string | null {
  const na = norm(a);
  const nb = norm(b);
  const grams = new Set<string>();
  for (let i = 0; i + n <= na.length; i++) grams.add(na.slice(i, i + n));
  for (let i = 0; i + n <= nb.length; i++) {
    const g = nb.slice(i, i + n);
    if (grams.has(g)) return g;
  }
  return null;
}
const fieldsToCompare = ['description', 'parseQuote', 'philosophy', 'memory', 'memoryFallback', 'alone', 'hiddenFace'] as const;
const isAlternativePair = (a: string, b: string) =>
  (a === 'memory' && b === 'memoryFallback') || (a === 'memoryFallback' && b === 'memory');
let overlapCount = 0;
for (const r of rows) {
  const hits: string[] = [];
  for (let i = 0; i < fieldsToCompare.length; i++) {
    for (let j = i + 1; j < fieldsToCompare.length; j++) {
      const a = fieldsToCompare[i];
      const b = fieldsToCompare[j];
      if (isAlternativePair(a, b)) continue; // 二者互斥，不会同屏出现
      const g = sharedLong(r[a], r[b]);
      if (g) hits.push(`${a}↔${b}:${g}`);
    }
  }
  if (hits.length) { overlapCount++; no(`${r.name} 模块间重复：${hits.join(' ; ')}`); }
}
if (overlapCount === 0) ok('16 人格的模块间无 ≥12 字重复片段');

console.log(`\n══════ 结果：${pass} 通过 / ${fail} 失败 ══════`);
if (fail > 0) process.exitCode = 1;
