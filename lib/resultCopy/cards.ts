/**
 * 香水卡短句的信号驱动取值口（阶段 2）
 *
 * 与文案引擎同构：以 48 条手写非 AI 短句作原子池，按 AnswerSignal 的气质向量
 * 软加权选句；人格本人 3 条 + 同香水其他人格的句子都有软加成，
 * 仍遵守「只软加减、绝不硬过滤」。
 *
 * 兜底链：signal 缺失（demo / 分享卡 / SSR / 清缓存）→ 原 getPerfumeCardQuote()
 * 精确键与人格专属兜底句，保证 audit-card-quotes 的覆盖契约不变。
 */
import { RADAR_DIMS, getRadarScores, type RadarDim } from '../personalities';
import { PERFUME_CARD_QUOTES, CARD_QUOTE_FALLBACKS, getPerfumeCardQuote } from '../perfumeCardQuotes';
import { buildAnswerSignal, signalRand, type AnswerSignal } from '../resultSignal';
import { signalVector } from './compose';

const WINDOW_K = 5;
const OWNER_BONUS = 26;
const AFFINITY_WEIGHT = 30;
const TILT = 3;
const center = (x: number) => x - 0.5;

type Atom = { text: string; owner: string; perfume: string; vec: Record<RadarDim, number> };

const ATOMS: Atom[] = Object.entries(PERFUME_CARD_QUOTES).map(([key, text]) => {
  const [owner, perfume] = key.split('::');
  const src = getRadarScores(owner);
  const vec = {} as Record<RadarDim, number>;
  for (const d of RADAR_DIMS) vec[d] = src[d] ?? 0;
  return { text, owner, perfume, vec };
});

function cosineCentered(a: Record<RadarDim, number>, b: Record<RadarDim, number>): number {
  let dot = 0, na = 0, nb = 0;
  for (const d of RADAR_DIMS) {
    const x = center(a[d] ?? 0.5), y = center(b[d] ?? 0.5);
    dot += x * y; na += x * x; nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / Math.sqrt(na * nb);
}

/** 给 3 支香水各选一句：同信号 → 同结果；不同信号 → 可能不同 */
export function getDynamicCardQuote(
  personalityName: string,
  perfumeName: string,
  originalQuote?: string,
  slot = -1,
): string {
  const fallback = getPerfumeCardQuote(personalityName, perfumeName, originalQuote);
  const signal = buildAnswerSignal(personalityName);
  if (!signal) return fallback;

  const vec = signalVector(signal);
  // 槽位号（本命/进阶/尝试）比香水名稳定：首访动态推荐落定前后不会换句
  const purpose = `card:${slot >= 0 ? slot : perfumeName}`;
  const scored = ATOMS.map((atom) => {
    const affinity = cosineCentered(vec, atom.vec) * AFFINITY_WEIGHT;
    const owner = atom.owner === signal.personalityName ? OWNER_BONUS : 0;
    const tilt = (signalRand(signal, `tilt:${purpose}:${atom.owner}:${atom.perfume}`) - 0.5) * 2 * TILT;
    return { atom, score: 50 + affinity + owner + tilt };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, WINDOW_K);

  if (scored.length === 0) return fallback;
  const total = scored.reduce((sum, x) => sum + Math.max(0.01, x.score), 0);
  let r = signalRand(signal, `pick:${purpose}`) * total;
  let chosen = scored[scored.length - 1];
  for (const x of scored) {
    r -= Math.max(0.01, x.score);
    if (r <= 0) { chosen = x; break; }
  }
  return chosen.atom.text;
}

/** 门禁用：暴露原子池规模，便于守覆盖与差异度 */
export const CARD_QUOTE_ATOM_COUNT = ATOMS.length;
export function rankCardQuoteAtoms(s: AnswerSignal, perfumeName: string) {
  const vec = signalVector(s);
  return ATOMS.map((atom) => ({ ...atom, affinity: cosineCentered(vec, atom.vec) }));
}
export { CARD_QUOTE_FALLBACKS };
