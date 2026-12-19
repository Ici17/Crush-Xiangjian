/**
 * audit-card-quotes.ts —— 人格 × 香水卡手写短句门禁（第 17 个 audit）
 *
 * 守什么：结果页香水卡原来显示香水库 quote（同一支香跨人格共用），
 * 用户实测「换人格卡片文案一样」。现在改为 48 条手写非 AI 短句 + 16 条人格兜底句。
 *
 *   A. canonical 48 组合（getRecommendations）必须被逐条覆盖，且不能有孤儿键
 *   B. 48 + 16 条文本不得整条重复，也不得有 ≥12 字长片段互撞
 *   C. 与同人格其他模块（解析金句/用香哲学/记忆/隐藏面/独处用法）不得有 ≥12 字片段重复
 *   D. 品牌硬词 / 价格数字 / 极限词零命中；不得出现香调词（避免编造事实）
 *   E. getPerfumeCardQuote 对未知组合必须走人格专属兜底，不退回香水原 quote
 */
import { PERSONALITIES, getRecommendations, getParseQuote, getUsagePhilosophy, getUsageGuide, getHiddenFace, getPersonality } from "@/lib/personalities";
import { getMemorySceneFallback } from "@/lib/memoryScenes";
import { PERFUMES } from "@/lib/data";
import { buildNoteVocabulary } from "@/lib/contentGuard";
import { PERFUME_CARD_QUOTES, CARD_QUOTE_FALLBACKS, getPerfumeCardQuote } from "@/lib/perfumeCardQuotes";

let pass = 0;
let fail = 0;
const ok = (m: string) => { pass++; console.log(`  ✅ ${m}`); };
const no = (m: string) => { fail++; console.log(`  ❌ ${m}`); };
const norm = (s: string) => s.replace(/[，。！？、；：""''（）()\s·—…《》「」『』,.:;!?"'\-]/g, "").toLowerCase();

const BANNED = ['转运', '改命', '招桃花', '灵验', '命中注定', '缘分', '灵魂伴侣', '天作之合', '非你不可', '治愈', '绝对', '永久', '顶级', '100%'];
const names = PERSONALITIES.map((p) => p.name);
const canonical = names.flatMap((n) => getRecommendations(n).map((r) => `${n}::${r.name}`));
const keys = Object.keys(PERFUME_CARD_QUOTES);
const all = [
  ...keys.map((k) => ({ who: k, text: PERFUME_CARD_QUOTES[k] })),
  ...names.map((n) => ({ who: `兜底::${n}`, text: CARD_QUOTE_FALLBACKS[n] ?? '' })),
];

console.log("【A. canonical 48 组合覆盖】");
const missing = canonical.filter((k) => !keys.includes(k));
const orphan = keys.filter((k) => !canonical.includes(k));
missing.length === 0 && orphan.length === 0 && keys.length === 48
  ? ok(`48 条全覆盖、无孤儿键（canonical ${canonical.length} / 表 ${keys.length}）`)
  : no(`覆盖异常：缺 ${missing.join(' ')} ；孤儿 ${orphan.join(' ')} ；表 ${keys.length}`);
names.every((n) => !!CARD_QUOTE_FALLBACKS[n]) && Object.keys(CARD_QUOTE_FALLBACKS).length === 16
  ? ok('16 人格兜底句齐全')
  : no('人格兜底句缺档');

function sharedLong(a: string, b: string, n = 12): string | null {
  const na = norm(a), nb = norm(b);
  const grams = new Set<string>();
  for (let i = 0; i + n <= na.length; i++) grams.add(na.slice(i, i + n));
  for (let i = 0; i + n <= nb.length; i++) {
    const g = nb.slice(i, i + n);
    if (grams.has(g)) return g;
  }
  return null;
}

console.log("\n【B. 卡片短句重复 / 长片段互撞】");
const exact = new Map<string, string[]>();
for (const { who, text } of all) exact.set(norm(text), [...(exact.get(norm(text)) ?? []), who]);
const dup = [...exact.values()].filter((g) => g.length > 1);
dup.length === 0 ? ok(`${all.length} 条无整条重复`) : no(`整条重复：${dup.map((g) => g.join('/')).join(' ; ')}`);
const overlaps: string[] = [];
for (let i = 0; i < all.length; i++) {
  for (let j = i + 1; j < all.length; j++) {
    const g = sharedLong(all[i].text, all[j].text);
    if (g) overlaps.push(`${all[i].who}↔${all[j].who}:${g}`);
  }
}
overlaps.length === 0 ? ok('任意两条无 ≥12 字重复片段') : no(`长片段互撞：${overlaps.slice(0, 5).join(' ; ')}`);

console.log("\n【C. 与同人格其他模块】");
const moduleHits: string[] = [];
for (const k of keys) {
  const n = k.split('::')[0];
  const modules: [string, string][] = [
    ['解析金句', getParseQuote(n)],
    ['用香哲学', getUsagePhilosophy(n)],
    ['记忆场景', getMemorySceneFallback(n).description],
    ['隐藏面', getHiddenFace(n).content],
    ['独处用法', getUsageGuide(n)[0]?.text ?? ''],
    ['性格解读', getPersonality(n).description],
  ];
  for (const [label, text] of modules) {
    const g = sharedLong(PERFUME_CARD_QUOTES[k], text);
    if (g) moduleHits.push(`${k}↔${label}:${g}`);
  }
}
moduleHits.length === 0 ? ok('48 条与同人格 6 个模块无 ≥12 字重复') : no(`模块撞车：${moduleHits.slice(0, 5).join(' ; ')}`);

console.log("\n【D. 合规 / 不编造香调事实】");
const hits = all.flatMap(({ who, text }) => BANNED.filter((w) => text.includes(w)).map((w) => `${who}:${w}`));
const priceHits = all.filter(({ text }) => /[¥\d]/.test(text)).map(({ who }) => who);
hits.length === 0 && priceHits.length === 0
  ? ok('硬词 / 极限词 / 价格数字零命中')
  : no(`违规：${hits.join(' ')} ${priceHits.join(' ')}`);

// 香调词一律不进卡片短句：三调事实已由卡片自身展示，短句只写人格气质
const noteWords = buildNoteVocabulary(PERFUMES);
const noteHits = all.flatMap(({ who, text }) => noteWords.filter((w) => text.includes(w)).map((w) => `${who}:${w}`));
noteHits.length === 0 ? ok(`未出现任何香调词（词表 ${noteWords.length}）`) : no(`短句点名香调：${noteHits.slice(0, 8).join(' ')}`);

console.log("\n【E. 未知组合兜底】");
const fallbackOk = names.every((n) => {
  const got = getPerfumeCardQuote(n, '__不存在的香水__', '原有 quote');
  return got === CARD_QUOTE_FALLBACKS[n];
});
fallbackOk ? ok('16 人格未知组合均走人格专属兜底，不退回香水 quote') : no('未知组合兜底失效');

console.log(`\n══════ 结果：${pass} 通过 / ${fail} 失败 ══════`);
if (fail > 0) process.exitCode = 1;
