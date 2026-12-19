/**
 * audit-result-signal.ts —— 结果页表达层动态化门禁（第 18 个 audit）
 *
 * 守什么：2026-12-20 把「人格名 → 固定一句」改成「答题信号 → 文案原子池软加权」，
 * 必须保证：同信号同结果（刷新/分享不漂移）、无信号回落静态表、永不空白、
 * 卡片短句既动态又不锁死、不读 PII、不越界到人格身份层。
 */
import { PERSONALITIES } from '@/lib/personalities';
import { signalKey, signalRand, type AnswerSignal } from '@/lib/resultSignal';
import { RESULT_MODULES, staticResultCopy, getResultCopy, composeResultCopy } from '@/lib/resultCopy';
import { getDynamicCardQuote, CARD_QUOTE_ATOM_COUNT } from '@/lib/resultCopy/cards';
import { getPerfumeCardQuote, PERFUME_CARD_QUOTES, CARD_QUOTE_FALLBACKS } from '@/lib/perfumeCardQuotes';
import { PROBE_SIGNALS, PROBE_CASES } from './fixtures/result-signals';

let pass = 0, fail = 0;
const ok = (m: string) => { pass++; console.log(`  ✅ ${m}`); };
const no = (m: string) => { fail++; console.log(`  ❌ ${m}`); };

const signals = PROBE_SIGNALS('霜冷');
const composed = signals.map((s) => composeResultCopy(s, staticResultCopy(s.personalityName)));

console.log('【A. 确定性：同信号必须逐字相同】');
const repeat = signals.map((s) => composeResultCopy(s, staticResultCopy(s.personalityName)));
JSON.stringify(composed) === JSON.stringify(repeat)
  ? ok(`${PROBE_CASES.length} 组信号重跑完全一致`)
  : no('编排结果不确定，刷新会漂移');
const keys = signals.map(signalKey);
keys.length === signals.length && new Set(keys).size === keys.length
  ? ok(`${keys.length} 组信号 key 互不相同`)
  : no('信号 key 发生碰撞');
signals.every((s) => signalRand(s, 'x') === signalRand(s, 'x'))
  ? ok('signalRand 稳定')
  : no('signalRand 不稳定');

console.log('\n【B. 兜底链：无信号时回落静态表】');
// Node 下 window 未定义 → buildAnswerSignal 返回 null
getResultCopy('霜冷').parseQuote === staticResultCopy('霜冷').parseQuote
  ? ok('SSR / demo / 清缓存 → 静态表（canonical 视图零漂移）')
  : no('兜底链失效');
const unknown = getDynamicCardQuote('霜冷', '__不存在的香水__', '原有 quote');
unknown === CARD_QUOTE_FALLBACKS['霜冷'] && unknown !== '原有 quote'
  ? ok('未知香水组合走人格专属兜底，不退回香水原 quote')
  : no(`未知组合兜底失效：${unknown}`);

console.log('\n【C. 零硬过滤：任何信号下每个模块都有文案】');
let empty = 0;
for (let i = 0; i < composed.length; i++) {
  for (const m of RESULT_MODULES) if (!composed[i][m]) { empty++; no(`信号 ${i + 1} 的 ${m} 为空`); }
}
if (empty === 0) ok(`${composed.length} × ${RESULT_MODULES.length} = ${composed.length * RESULT_MODULES.length} 个位置全部非空`);

console.log('\n【D. 卡片短句：动态但不锁死精确键】');
// 卡片引擎读 signal，门禁下用 compose 的同口径探针：把信号写入临时存储再读
const g = globalThis as unknown as { window?: unknown; localStorage?: unknown };
const oldW = g.window, oldLS = g.localStorage;
const store = new Map<string, string>();
g.window = {};
g.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
};
try {
  store.set('crushxiangjian_personality_id', '霜冷');
  store.set('cx_vid', 'vid-audit');
  const perfumes = ['昆仑煮雪', '灰色岩兰草', '森林松途'];
  let bad = 0;
  for (const [slot, pn] of perfumes.entries()) {
    const vals = PROBE_CASES.map((c, i) => {
      store.set('crushxiangjian_calibration_choices', JSON.stringify(c.cal));
      store.set('crushxiangjian_radar_scores', JSON.stringify(c.radar));
      store.set('crushxiangjian_path_labels', JSON.stringify(c.path));
      return getDynamicCardQuote('霜冷', pn, 'orig', slot);
    });
    const uniq = new Set(vals).size;
    const exact = vals.filter((v) => v === PERFUME_CARD_QUOTES[`霜冷::${pn}`]).length;
    if (uniq < 4 || exact / vals.length > 0.7 || vals.some((v) => !v)) {
      bad++; no(`${pn}: 唯一 ${uniq}/${vals.length}，精确键命中 ${exact}/${vals.length}`);
    }
  }
  if (bad === 0) ok(`3 支香水 × ${PROBE_CASES.length} 组信号：均 ≥4 种短句、精确键不锁死、非空`);
  CARD_QUOTE_ATOM_COUNT === Object.keys(PERFUME_CARD_QUOTES).length
    ? ok(`卡片原子池 ${CARD_QUOTE_ATOM_COUNT} 条 = 手写 48 条，无新增 AI 文案`)
    : no(`原子池规模异常：${CARD_QUOTE_ATOM_COUNT}`);
  store.clear();
  getDynamicCardQuote('霜冷', '__不存在__', 'orig') === getPerfumeCardQuote('霜冷', '__不存在__', 'orig')
    ? ok('清缓存后卡片回落精确键/人格兜底')
    : no('卡片兜底链失效');
} finally {
  g.window = oldW; g.localStorage = oldLS;
}

console.log('\n【E. 零 PII / 不越界到身份层】');
const pii = ['@', 'iPhone', 'userAgent', 'phone', 'openid'];
keys.every((k) => pii.every((w) => !k.includes(w)))
  ? ok('signalKey 不含邮箱 / UA / 手机 / openid')
  : no('信号里出现 PII 线索');
const signalFields = Object.keys(signals[0]).sort().join(',');
signalFields === 'calChoices,pathLabels,personalityName,radar,seed'
  ? ok(`AnswerSignal 字段集合固定（${signalFields}）`)
  : no(`信号字段越界：${signalFields}`);
PERSONALITIES.every((p) => !('description' in composed[0]) && !('tagline' in composed[0]))
  ? ok('编排输出不含人格身份层字段（description / tagline）')
  : no('表达层越界改到了身份层');

console.log(`\n══════ 结果：${pass} 通过 / ${fail} 失败 ══════`);
if (fail > 0) process.exitCode = 1;
