/**
 * 结果页文案统一取值口。
 *
 * 兜底链（关键）：signal 缺失 → 现有 getXxx(人格名) 静态表。
 * demo 页 / 分享卡 / SSR / 清缓存后仍走原表，保证 canonical 视图零漂移；
 * 真实用户答完题后，由答题信号在文案原子池里软加权选句。
 *
 * 不在本口的文案（有意保持）：
 *   - AI 产物：UNLOCK_DEEP / PERFUME_NARRATIVES / F7 档案 / F5 香签（键与 AiBadge 不变）
 *   - 人格身份层：description / tagline / direction / 雷达 / 香水事实
 *   - 分享卡与导出文案：getShareQuote / getSharePerfumeReason（需可复现、不进 AI）
 *   - 专属记忆 getMemoryScene：已由推荐香水 + 情绪种子驱动，本身即动态
 */
import {
  getParseQuote, getUsagePhilosophy, getUsageGuide, getScentAdvice,
  getHiddenFace, getContrastScent, getScentBlueprint,
} from '../personalities';
import { buildAnswerSignal } from '../resultSignal';
import { composeResultCopy, type ResultCopyText } from './compose';

export type ResultCopy = ResultCopyText;
export type { ResultModule, CopyAtom } from './pools';
export { RESULT_MODULES, STAGE1_MODULES, COPY_POOLS } from './pools';
export { composeResultCopy, composeStage1, signalVector, calibrationVector } from './compose';

/** 场合卡顺序与 getUsageGuide() 一致 */
export const GUIDE_MODULES = ['alone', 'dating', 'office', 'travel'] as const;

export function staticResultCopy(personalityName: string): ResultCopy {
  const guide = getUsageGuide(personalityName);
  const advice = getScentAdvice(personalityName);
  return {
    parseQuote: getParseQuote(personalityName),
    philosophy: getUsagePhilosophy(personalityName),
    alone: guide[0]?.text ?? '',
    dating: guide[1]?.text ?? '',
    office: guide[2]?.text ?? '',
    travel: guide[3]?.text ?? '',
    explore1: advice.explore1,
    explore2: advice.explore2,
    firstMeeting: advice.firstMeeting,
    intimateRelation: advice.intimateRelation,
    relationAdvice: advice.relationAdvice,
    hiddenFace: getHiddenFace(personalityName).content,
    contrastWhy: getContrastScent(personalityName).why,
    blueprintSignature: getScentBlueprint(personalityName).signature,
  };
}

export function getResultCopy(personalityName: string): ResultCopy {
  const fallback = staticResultCopy(personalityName);
  const signal = buildAnswerSignal(personalityName);
  if (!signal) return fallback;
  return composeResultCopy(signal, fallback);
}
