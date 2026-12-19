/**
 * 信号驱动的结果页文案编排（零中心软加权 + 窗口 K + 加权随机）
 *
 * 与 lib/matchPerfumes.ts / lib/scentPicker.ts 保持同一种打分哲学：
 *   score = 50 + Σ 零中心增量；只软加减，绝不硬过滤到空。
 * 输入全部来自 AnswerSignal（真实答题结果），随机性只由信号哈希提供，
 * 因此「同信号 → 同文案」，刷新、分享、重复进入不会漂移。
 */
import { QUESTIONS } from '../branchingQuestions';
import { RADAR_DIMS, type RadarDim } from '../personalities';
import { signalRand, type AnswerSignal } from '../resultSignal';
import { COPY_POOLS, RESULT_MODULES, type ResultModule, type CopyAtom } from './pools';

export type ResultCopyText = Record<ResultModule, string>;

/** 人格归属的软加成：足以保住特质可辨识，又不足以锁死成固定映射 */
const OWNER_BONUS = 38;
/** 气质契合度权重（余弦，[-1,1]） */
const AFFINITY_WEIGHT = 30;
/** 候选窗口与下限：与推荐层「窗口 K + 下限」同构 */
const WINDOW_K = 5;
const RELEVANCE_FLOOR = 35;
/** 同屏已选句 / 已用开头 3 字的软降权（同 lib/scentPicker 的「最近推过」） */
const USED_PENALTY = 0.35;
const HEAD_PENALTY = 0.5;
/** 每模块的小幅倾斜，仍由信号哈希决定，不引入运行时随机 */
const TILT = 3;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const center = (x: number) => x - 0.5;
const strip = (s: string) => s.replace(/[，。！？、；：""''（）()\s·—…《》「」『』,.:;!?"'\-]/g, '');

/** 同屏任意两句不得共享 ≥4 字片段（与 audit-result-copy 的 E 项同口径） */
export function shared4(a: string, b: string): boolean {
  const x = strip(a), y = strip(b);
  const grams = new Set<string>();
  for (let i = 0; i + 4 <= x.length; i++) grams.add(x.slice(i, i + 4));
  for (let i = 0; i + 4 <= y.length; i++) if (grams.has(y.slice(i, i + 4))) return true;
  return false;
}

/** 与已选句片段冲突时的软降权系数（不硬过滤候选） */
const COLLIDE_PENALTY = 0.001;

/** 由 6 项校准 choice 的 personalityBias 反推气质向量（真实答题语义，不是哈希噪声） */
export function calibrationVector(calChoices: string[]): Record<RadarDim, number> {
  const v = {} as Record<RadarDim, number>;
  for (const d of RADAR_DIMS) v[d] = 0.5;
  for (const id of calChoices) {
    const qid = id.slice(0, 4);
    const q = QUESTIONS[qid];
    if (!q) continue;
    const choice = q.choices.find((c) => c.id === id);
    const bias = choice?.personalityBias as Partial<Record<string, number>> | undefined;
    if (!bias) continue;
    for (const d of RADAR_DIMS) {
      // 英文 key（woody/floral/…）→ 中文 RADAR_DIMS 键
      const en = RADAR_EN[d];
      if (en && typeof bias[en] === 'number') v[d] = clamp01(v[d] + bias[en]! / 140);
    }
  }
  return v;
}

const RADAR_EN: Record<RadarDim, string> = {
  木质: 'woody', 清新: 'fresh', 东方: 'oriental', 美食: 'gourmand', 柑橘: 'citrus', 花香: 'floral',
};

/** 合并雷达（主信号）与校准向量（次信号） */
export function signalVector(s: AnswerSignal): Record<RadarDim, number> {
  const cal = calibrationVector(s.calChoices);
  const v = {} as Record<RadarDim, number>;
  for (const d of RADAR_DIMS) v[d] = clamp01(s.radar[d] * 0.6 + cal[d] * 0.4);
  return v;
}

function cosineCentered(a: Record<RadarDim, number>, b: Record<RadarDim, number>): number {
  let dot = 0, na = 0, nb = 0;
  for (const d of RADAR_DIMS) {
    const x = center(a[d] ?? 0.5), y = center(b[d] ?? 0.5);
    dot += x * y; na += x * x; nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / Math.sqrt(na * nb);
}

function scoreAtom(atom: CopyAtom, vec: Record<RadarDim, number>, s: AnswerSignal, mod: ResultModule): number {
  const affinity = cosineCentered(vec, atom.vec) * AFFINITY_WEIGHT;
  const owner = atom.owner === s.personalityName ? OWNER_BONUS : 0;
  const tilt = (signalRand(s, `tilt:${mod}:${atom.owner}`) - 0.5) * 2 * TILT;
  return 50 + affinity + owner + tilt;
}

/**
 * 按信号选出每个模块一句。fallback 是现有静态表结果，
 * 仅在窗口异常（理论上不会发生）时兜底，保证永不空白。
 */
export function composeResultCopy(s: AnswerSignal, fallback: ResultCopyText): ResultCopyText {
  const vec = signalVector(s);
  const out = { ...fallback };
  const used = new Set<string>();
  const usedHeads = new Set<string>();
  const usedTexts: string[] = [];
  const collides = (text: string) => usedTexts.some((u) => shared4(u, text));

  for (const mod of RESULT_MODULES) {
    const pool = COPY_POOLS[mod];
    const scored = pool
      .map((atom) => ({ atom, score: scoreAtom(atom, vec, s, mod) }))
      .map((x) => {
        const head = x.atom.text.slice(0, 3);
        let w = Math.max(0.01, x.score);
        if (used.has(x.atom.text)) w *= USED_PENALTY;
        if (usedHeads.has(head)) w *= HEAD_PENALTY;
        if (collides(x.atom.text)) w *= COLLIDE_PENALTY;
        return { ...x, weight: w, head };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, WINDOW_K)
      .filter((x) => x.score >= RELEVANCE_FLOOR);

    if (scored.length === 0) continue; // 保留 fallback
    const total = scored.reduce((sum, x) => sum + x.weight, 0);
    let r = signalRand(s, `pick:${mod}`) * total;
    let chosen = scored[scored.length - 1];
    for (const x of scored) {
      r -= x.weight;
      if (r <= 0) { chosen = x; break; }
    }
    // 极端情况下加权随机仍可能落到冲突句：改选窗口内首个不冲突项（按分数序）
    if (collides(chosen.atom.text)) {
      const alt = scored.find((x) => !collides(x.atom.text));
      if (alt) chosen = alt;
    }
    out[mod] = chosen.atom.text;
    used.add(chosen.atom.text);
    usedHeads.add(chosen.head);
    usedTexts.push(chosen.atom.text);
  }
  return out;
}

/** 阶段 1 兼容别名 */
export const composeStage1 = composeResultCopy;
