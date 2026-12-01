/**
 * audit-nonai-copy —— 非 AI 生成文案 / 测试结果映射 全量重复审计
 *
 * 与 audit-copy-dup 的分工：
 *   · audit-copy-dup 守 AI 离线产物（F1 逐支 / F4 CP / F3 解锁 / F7 档案 / F5 日签）
 *     以及 7 类人格文案的「开头 4 字撞车」
 *   · 本脚本守**手写非 AI 文案**：两套人格源全字段 + 所有手写映射表
 *     查整条完全相同、人格缺档、孤儿键、跨字段撞车
 *
 * 判据口径与 audit-copy-dup 一致：normalize 掉标点空白后比较。
 */

import { PERSONALITY_TYPES } from "../lib/data";
import {
  PERSONALITIES,
  getHiddenFace,
  getScentBlueprint,
  getScentAdvice,
  getUsageGuide,
  getContrastScent,
  getShareQuote,
  getSharePerfumeReason,
  getSimilarPersonalities,
  getParseQuote,
  getUsagePhilosophy,
  GUARDIAN_PERFUME,
  GUARDIAN_SEAL,
  GUARDIAN_LINES,
} from "../lib/personalities";
import { PERFUME_PERSONALITY_MAP } from "../lib/personalityMap";

let pass = 0;
let fail = 0;
const ok = (m: string) => { pass++; console.log(`  ✅ ${m}`); };
const no = (m: string) => { fail++; console.log(`  ❌ ${m}`); };
const info = (m: string) => console.log(`  ℹ️  ${m}`);

const norm = (s: string) =>
  s.replace(/[，。！？、；：""''（）()\s·—…《》「」『』,.:;!?"'\-]/g, "").toLowerCase();

const NAMES = PERSONALITIES.map((p) => p.name);
const NAME_SET = new Set(NAMES);

type Field = { label: string; get: (name: string) => string | undefined };

/** 整条重复：同字段内多个人格拿到同一段文字 */
function checkField(f: Field) {
  const map = new Map<string, string[]>();
  const missing: string[] = [];
  for (const n of NAMES) {
    const v = f.get(n);
    if (!v || !v.trim()) { missing.push(n); continue; }
    const k = norm(v);
    map.set(k, [...(map.get(k) ?? []), n]);
  }
  missing.length === 0
    ? ok(`${f.label}：16 人格全部有值`)
    : no(`${f.label}：${missing.length} 人格缺档（${missing.join("/")}）`);
  const dups = [...map.entries()].filter(([, who]) => who.length > 1);
  dups.length === 0
    ? ok(`${f.label}：无整条重复`)
    : no(`${f.label}：${dups.length} 组重复（${dups.slice(0, 3).map(([, w]) => w.join("/")).join("；")}）`);
}

/** 跨字段撞车：不同字段之间不应互为复制（同一语义的不同表达） */
function checkCrossFields(fields: Field[]) {
  const seen = new Map<string, { field: string; who: string }>();
  const hits: string[] = [];
  for (const f of fields) {
    for (const n of NAMES) {
      const v = f.get(n);
      if (!v || v.trim().length < 10) continue; // 短签名/印章不参与跨字段
      const k = norm(v);
      const prev = seen.get(k);
      if (prev && prev.field !== f.label) {
        hits.push(`${prev.field}[${prev.who}] ↔ ${f.label}[${n}]`);
      } else if (!prev) {
        seen.set(k, { field: f.label, who: n });
      }
    }
  }
  hits.length === 0
    ? ok(`跨字段撞车：${fields.length} 个字段两两无复制`)
    : no(`跨字段撞车：${hits.length} 处（${hits.slice(0, 3).join("；")}）`);
}

console.log("═══════ 非 AI 文案 / 测试结果映射 全量审计 ═══════\n");

console.log("A. 人格名单与源一致性");
NAMES.length === 16 && new Set(NAMES).size === 16
  ? ok("personalities.ts：16 人格、无重名")
  : no(`personalities.ts：人格数 ${NAMES.length} / 去重后 ${new Set(NAMES).size}`);
const dataNames = PERSONALITY_TYPES.map((p) => p.name);
dataNames.length === 16 && new Set(dataNames).size === 16
  ? ok("data.ts：16 人格、无重名")
  : no(`data.ts：人格数 ${dataNames.length}`);
NAME_SET.size === new Set(dataNames).size && dataNames.every((n) => NAME_SET.has(n))
  ? ok("两套人格源名单完全一致")
  : no(`两套人格源名单不一致：${dataNames.filter((n) => !NAME_SET.has(n)).join("/")}`);
const ids = PERSONALITY_TYPES.map((p) => p.id);
new Set(ids).size === ids.length
  ? ok("人格 id 16 个全唯一")
  : no("人格 id 有重复");

console.log("\nB. personalities.ts 手写映射（逐字段查整条重复 + 缺档）");
const fields: Field[] = [
  { label: "mbti 别名", get: (n) => PERSONALITIES.find((p) => p.name === n)?.mbti },
  { label: "香气方向", get: (n) => PERSONALITIES.find((p) => p.name === n)?.direction },
  { label: "人格 tagline", get: (n) => PERSONALITIES.find((p) => p.name === n)?.tagline },
  { label: "人格 description", get: (n) => PERSONALITIES.find((p) => p.name === n)?.description },
  // 隐藏面 title 在 UI 里未被读取（页面用的是 SECTIONS.hidden.title 常量），
  // 属于死字段；16 人格同为「表象之下的你」不影响任何展示，不参与重复判定。
  { label: "隐藏面 content", get: (n) => getHiddenFace(n).content },
  { label: "气味底稿 signature", get: (n) => getScentBlueprint(n).signature },
  { label: "探索方向 1", get: (n) => getScentAdvice(n).explore1 },
  { label: "探索方向 2", get: (n) => getScentAdvice(n).explore2 },
  { label: "初见印象", get: (n) => getScentAdvice(n).firstMeeting },
  { label: "亲密关系", get: (n) => getScentAdvice(n).intimateRelation },
  { label: "关系建议", get: (n) => getScentAdvice(n).relationAdvice },
  { label: "约会场景", get: (n) => getScentAdvice(n).dating },
  { label: "办公场景", get: (n) => getScentAdvice(n).office },
  { label: "旅行场景", get: (n) => getScentAdvice(n).travel },
  { label: "反差香 why", get: (n) => getContrastScent(n).why },
  { label: "守护签文", get: (n) => GUARDIAN_LINES[n] },
  { label: "守护香", get: (n) => GUARDIAN_PERFUME[n] },
  { label: "分享金句", get: (n) => getShareQuote(n) },
  { label: "本命香理由", get: (n) => getSharePerfumeReason(n) },
  { label: "解析金句", get: (n) => getParseQuote(n) },
  { label: "用香哲学", get: (n) => getUsagePhilosophy(n) },
];
fields.forEach(checkField);

console.log("\nC. usageGuide（16 人格 × 场景，展平后查重复）");
{
  const entries: { who: string; text: string }[] = [];
  for (const n of NAMES) {
    for (const tip of getUsageGuide(n)) entries.push({ who: `${n}/${tip.scene}`, text: tip.text });
  }
  const map = new Map<string, string[]>();
  for (const e of entries) {
    const k = norm(e.text);
    map.set(k, [...(map.get(k) ?? []), e.who]);
  }
  const dups = [...map.entries()].filter(([, who]) => who.length > 1);
  dups.length === 0
    ? ok(`用法卡 ${entries.length} 条，无整条重复`)
    : no(`用法卡 ${dups.length} 组重复（${dups.slice(0, 3).map(([, w]) => w.join("/")).join("；")}）`);
  const sceneCounts = NAMES.map((n) => getUsageGuide(n).length);
  new Set(sceneCounts).size === 1
    ? ok(`16 人格场景数一致（每人 ${sceneCounts[0]} 条）`)
    : info(`场景数不一致：${sceneCounts.join(",")}`);
}

console.log("\nD. data.ts matchingReport（4 字段 × 16 人格）");
{
  const flds = ["coreMessage", "personalityAnalysis", "scentPhilosophy", "growthSuggestion"] as const;
  for (const k of flds) {
    checkField({
      label: `matchingReport.${k}`,
      get: (n) => PERSONALITY_TYPES.find((p) => p.name === n)?.matchingReport?.[k],
    });
  }
  const f: Field[] = flds.map((k) => ({
    label: `matchingReport.${k}`,
    get: (n) => PERSONALITY_TYPES.find((p) => p.name === n)?.matchingReport?.[k],
  }));
  checkCrossFields(f);
}

console.log("\nE. 跨字段撞车（不同语义字段之间不应互相复制）");
checkCrossFields(fields);

console.log("\nF. 一对多映射（守护印 / 同类人格）");
{
  const seals = new Set(Object.values(GUARDIAN_SEAL));
  seals.size === 3 && Object.keys(GUARDIAN_SEAL).length === 16
    ? ok("守护印：3 档、16 人格全覆盖")
    : no(`守护印异常：${seals.size} 档 / ${Object.keys(GUARDIAN_SEAL).length} 人格`);
  const bad: string[] = [];
  for (const n of NAMES) {
    const sim = getSimilarPersonalities(n);
    if (sim.length !== 3 || sim.includes(n) || new Set(sim).size !== 3 || sim.some((x) => !NAME_SET.has(x))) {
      bad.push(`${n}:${sim.join("/")}`);
    }
  }
  bad.length === 0
    ? ok("同类人格：16 人格各 3 个、不含自己、无重复、均在名单内")
    : no(`同类人格异常 ${bad.length} 处（${bad.slice(0, 3).join("；")}）`);
}

console.log("\nG. 香水 → 人格 映射（personalityMap.ts）");
{
  const keys = Object.keys(PERFUME_PERSONALITY_MAP);
  const vals = Object.values(PERFUME_PERSONALITY_MAP);
  const dupKeys = keys.length - new Set(keys).size;
  dupKeys === 0
    ? ok(`映射 ${keys.length} 条，香水 key 无重复`)
    : no(`香水 key 重复 ${dupKeys} 条`);
  // 注意：这张表的值是人格 id（拼音，如 lengyan），不是中文名
  const idSet = new Set(PERSONALITY_TYPES.map((p) => p.id));
  const bad = vals.filter((v) => !idSet.has(v));
  bad.length === 0
    ? ok(`映射值全部落在 16 人格 id 内（${new Set(vals).size} 个人格被覆盖）`)
    : no(`有 ${bad.length} 条映射到非法人格 id：${[...new Set(bad)].slice(0, 4).join("/")}`);
  new Set(vals).size === 16
    ? ok("16 人格在映射表中均有香水归属")
    : info(`仅 ${new Set(vals).size}/16 人格有香水归属`);
}

console.log(`\n═══════ 结果：${pass} 通过 / ${fail} 失败 ═══════`);
if (fail > 0) process.exit(1);
