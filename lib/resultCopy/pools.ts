/**
 * 结果页「表达层」文案原子池（2026-12-20）
 *
 * 为什么复用现有 16 人格文案做池：这些句子已经逐条手写、互不重复、过了
 * audit-result-copy 的 E/F 门禁与合规检查。把它们从「人格 → 固定一句」
 * 变成「信号 → 在 16 条气质句里软加权选一条」，既不需要再写几百句，
 * 又天然实现「同一人格、不同答题结果读到不同文案」。
 *
 * ⚠️ 人格名只作为 base 软加成，不是硬映射：见 compose.ts 的 OWNER_BONUS。
 * ⚠️ 池是只读派生，不新增文案来源；AI 产物（UNLOCK_DEEP / PERFUME_NARRATIVES 等）
 *    不进池，仍按原键取值并挂 AiBadge。
 */
import {
  PERSONALITIES,
  RADAR_DIMS,
  getRadarScores,
  getParseQuote,
  getUsagePhilosophy,
  getUsageGuide,
  getScentAdvice,
  getHiddenFace,
  getContrastScent,
  getScentBlueprint,
  type RadarDim,
} from '../personalities';

/** 所有手写非 AI 文案模块（AI 产物 / 人格身份层 / 分享卡文案均不在此列） */
export const RESULT_MODULES = [
  // 阶段 1：用户最常看的同屏 6 块
  'parseQuote', 'philosophy', 'alone', 'dating', 'office', 'travel',
  // 阶段 2：关系 / 探索 / 隐藏面 / 反差香 / 气味底稿
  'explore1', 'explore2', 'firstMeeting', 'intimateRelation', 'relationAdvice',
  'hiddenFace', 'contrastWhy', 'blueprintSignature',
] as const;
export type ResultModule = (typeof RESULT_MODULES)[number];
/** 阶段 1 兼容别名（门禁与探测脚本仍可引用） */
export const STAGE1_MODULES = RESULT_MODULES.slice(0, 6) as unknown as readonly ResultModule[];

export type CopyAtom = {
  text: string;
  /** 原属人格（只用于 base 软加成与门禁统计，不做硬过滤） */
  owner: string;
  /** 该句的气质向量 = 原人格 canonical 六维雷达（0–1） */
  vec: Record<RadarDim, number>;
};

const GUIDE_INDEX: Record<'alone' | 'dating' | 'office' | 'travel', number> = {
  alone: 0, dating: 1, office: 2, travel: 3,
};

function textOf(mod: ResultModule, owner: string): string {
  if (mod === 'parseQuote') return getParseQuote(owner);
  if (mod === 'philosophy') return getUsagePhilosophy(owner);
  if (mod === 'hiddenFace') return getHiddenFace(owner).content;
  if (mod === 'contrastWhy') return getContrastScent(owner).why;
  if (mod === 'blueprintSignature') return getScentBlueprint(owner).signature;
  const guideKeys = ['alone', 'dating', 'office', 'travel'] as const;
  if ((guideKeys as readonly string[]).includes(mod)) {
    return getUsageGuide(owner)[GUIDE_INDEX[mod as (typeof guideKeys)[number]]]?.text ?? '';
  }
  const advice = getScentAdvice(owner);
  return (advice as unknown as Record<string, string>)[mod] ?? '';
}

function buildPool(mod: ResultModule): CopyAtom[] {
  return PERSONALITIES.map((p) => {
    const vec = getRadarScores(p.name);
    // 归一化成纯 0–1，避免 RADAR_DIMS 之外的键混入
    const clean = {} as Record<RadarDim, number>;
    for (const d of RADAR_DIMS) clean[d] = vec[d] ?? 0;
    return { text: textOf(mod, p.name), owner: p.name, vec: clean };
  }).filter((a) => a.text.length > 0);
}

export const COPY_POOLS = Object.fromEntries(
  RESULT_MODULES.map((m) => [m, buildPool(m)])
) as Record<ResultModule, CopyAtom[]>;
