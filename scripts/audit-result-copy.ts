/**
 * audit-result-copy.ts —— 结果页「人格文案塌缩」门禁（第 16 个 audit）
 *
 * 背景（2026-12-20 用户实测）：解锁版完整页里，换了几个人格仍读到一样的句子。
 * 根因不是映射错，而是三处模板只换一个变量：解析金句 16/16、用香哲学 16/16、
 * 专属记忆 12/16 共用同一骨架；用户感知就是「文案没跟着人格变」。
 *
 * 本门禁只守**人格文案**（不守香水自身的 quote —— 卡片 quote 已由
 * `lib/perfumeCardQuotes.ts` 逐人格覆盖，数据层残留的 signatureQuote 不再渲染）：
 *   A. 16 人格逐字段不得完全重复
 *   B. 去掉人格变量后，同一骨架不得铺到 ≥3 个人格
 *   C. 合规硬词不得出现在新增文案里
 *   D. 同一人格不同模块之间不得有 ≥12 字重复片段
 *
 * 2026-12-20 第二轮：用户截图反馈「整句不重复了，但读起来还是一样」。
 * 根因从「整条复制」变成「≥8 字短片段复用 + 同屏 ≥4 字片段复沓」，
 * 原先 12 字阈值抓不到。补 E / F 两项，口径按**单个用户实际会看到的那几块**：
 *   E. 用户可见手写字段，同字段跨人格不得有 ≥8 字片段互撞
 *   F. 同屏 6 块（性格解读/用香哲学/独处/约会/办公/旅行）任意两块不得共享 ≥4 字片段
 * AI 产物（UNLOCK_DEEP 深层文本 / memoryScene 等）走生成脚本 HUMAN_EDITS + 三道闸，不在本门禁范围。
 */
import { PERSONALITIES, getPersonality, getParseQuote, getUsagePhilosophy, getUsageGuide, getHiddenFace, getRecommendations, getScentAdvice } from "@/lib/personalities";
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
  const advice = getScentAdvice(name);
  const guide = getUsageGuide(name);
  return {
    name,
    parseQuote: getParseQuote(name),
    philosophy: getUsagePhilosophy(name),
    memory: sig ? getMemoryScene(name, sig).description : '',
    memoryFallback: getMemorySceneFallback(name).description,
    alone: guide[0]?.text ?? '',
    dating: guide[1]?.text ?? '',
    office: guide[2]?.text ?? '',
    travel: guide[3]?.text ?? '',
    explore2: advice.explore2,
    firstMeeting: advice.firstMeeting,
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

console.log('\n【E. 用户可见手写字段：同字段跨人格不得有 ≥8 字片段互撞】');
const visibleFields = ['philosophy', 'alone', 'dating', 'office', 'travel', 'explore2', 'firstMeeting'] as const;
let crossHits = 0;
for (const field of visibleFields) {
  const hits: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const g = sharedLong(rows[i][field], rows[j][field], 8);
      if (g) hits.push(`${rows[i].name}/${rows[j].name}:${g}`);
    }
  }
  if (hits.length) { crossHits += hits.length; no(`${field} 片段复用：${hits.slice(0, 4).join(' ; ')}`); }
}
if (crossHits === 0) ok(`${visibleFields.length} 个可见字段无 ≥8 字跨人格片段复用`);

console.log('\n【F. 同屏 6 块：任意两块不得共享 ≥4 字片段】');
const screenFields = ['description', 'philosophy', 'alone', 'dating', 'office', 'travel'] as const;
let screenHits = 0;
for (const r of rows) {
  const hits: string[] = [];
  for (let i = 0; i < screenFields.length; i++) {
    for (let j = i + 1; j < screenFields.length; j++) {
      const a = screenFields[i], b = screenFields[j];
      const g = sharedLong(r[a], r[b], 4);
      if (g) hits.push(`${a}↔${b}:${g}`);
    }
  }
  if (hits.length) { screenHits += hits.length; no(`${r.name} 同屏复沓：${hits.join(' ; ')}`); }
}
if (screenHits === 0) ok('16 人格同屏 6 块无 ≥4 字片段复沓');

console.log(`\n══════ 结果：${pass} 通过 / ${fail} 失败 ══════`);
if (fail > 0) process.exitCode = 1;
