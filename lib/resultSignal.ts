/**
 * AnswerSignal —— 结果页「表达层」的答题信号唯一真源（2026-12-20）
 *
 * 目标：同一人格的不同用户，因为答题路径 / 校准答案 / 雷达 / 推荐香不同，
 * 读到不同的结果页文案；信号不变则刷新后文案不变。
 *
 * 设计边界（对齐过的口径）：
 *   - 只做表达层的输入，**不改人格判定、雷达、canonical 推荐与香水事实**。
 *   - 纯同步函数、SSR 安全、零新增埋点、零新增上报、零新增存储键。
 *     所有字段都来自既有 STORAGE_KEYS / cx_vid，读取行为与
 *     getDynamicRecommendations() 一致。
 *   - 刻意不读 crushxiangjian_branch_progress.choices 原始项：pathLabels
 *     已是分支选择的语义化结果，够用且避免耦合答题存储结构。
 *   - 不含时间、随机数、UA、PII。signalKey 是稳定字符串，可直接做哈希种子。
 */
import {
  RADAR_DIMS,
  STORAGE_KEYS,
  getPathLabelsFromStorage,
  getRadarScoresFromStorage,
  type RadarDim,
} from './personalities';

export type AnswerSignal = {
  /** 人格名（身份层，仅作 base 权重，不参与决策） */
  personalityName: string;
  /** 六维雷达，0–1 */
  radar: Record<RadarDim, number>;
  /** 分支路径语义标签（≤7 个，如「余温」「旷野」） */
  pathLabels: string[];
  /** 6 项校准选择 id（如 cal1b / cal3c） */
  calChoices: string[];
  // ⚠️ 刻意不含「推荐 3 支香水」：该缓存由首次访问异步写入，
  //    若进 signalKey 会让首访与刷新读到不同文案（刷新漂移）。
  /** 稳定访客种子（不上报、只用于哈希） */
  seed: string;
};

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

/** 与 getVisitorId() 的迁移口径一致，但只读不写、不触发埋点 */
function readSeed(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem('cx_vid') || localStorage.getItem('cx_anon_session') || '';
  } catch {
    return '';
  }
}

/**
 * 组装信号。返回 null 表示「无有效答题数据」→ 调用方走兜底静态表
 * （demo 页、分享卡、SSR、清缓存后的异常态）。
 */
export function buildAnswerSignal(personalityName?: string): AnswerSignal | null {
  if (typeof window === 'undefined' || !personalityName) return null;

  let name = personalityName;
  try {
    name = localStorage.getItem(STORAGE_KEYS.PERSONALITY_ID) || personalityName;
  } catch {
    /* 存储不可用时沿用传入值 */
  }

  const radarStored = getRadarScoresFromStorage();
  const radar = {} as Record<RadarDim, number>;
  for (const d of RADAR_DIMS) radar[d] = radarStored?.[d] ?? 0;

  const pathLabels = getPathLabelsFromStorage();
  const calRaw = readJson<unknown>(STORAGE_KEYS.CALIBRATION_CHOICES, []);
  const calChoices = Array.isArray(calRaw) ? calRaw.filter((x): x is string => typeof x === 'string') : [];

  // 至少要有一项真实答题信号，否则视为兜底态（避免 demo/SSR 被当成有效信号）
  if (!radarStored && pathLabels.length === 0 && calChoices.length === 0) return null;

  return { personalityName: name, radar, pathLabels, calChoices, seed: readSeed() };
}

/** 稳定、可复现的信号字符串；字段顺序固定，浮点截断到 3 位避免无意义抖动 */
export function signalKey(s: AnswerSignal): string {
  const radar = RADAR_DIMS.map((d) => `${d}:${(s.radar[d] ?? 0).toFixed(3)}`).join(',');
  return [
    s.personalityName,
    radar,
    s.pathLabels.join('/'),
    s.calChoices.join('/'),
    s.seed,
  ].join('|');
}

/** FNV-1a + murmur3 finalizer：与 lib/scentPicker.ts 同一套口径 */
export function signalHash(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15; h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** 由信号派生 [0,1)：同一信号 + 同一用途 → 恒定值 */
export function signalRand(s: AnswerSignal, purpose: string): number {
  return signalHash(`${signalKey(s)}::${purpose}`) / 4294967296;
}
