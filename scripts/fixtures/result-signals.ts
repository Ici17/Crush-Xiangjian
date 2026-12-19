/**
 * 门禁共用的代表性答题信号矩阵（12 组）
 *
 * 为什么放在 scripts/fixtures 而不是 .data：CI 会跑 scripts/audit-*.ts，
 * 门禁必须能独立复现同一批信号；.data 是 gitignore 的本地临时目录。
 * 这 12 组覆盖 3 类气息偏向 × 3 类留香/场景 × 天气/雷区/预算的交叉，
 * 用来守「同人格不同答案 → 不同文案」的最小差异度。
 */
import { RADAR_DIMS, RADAR_KEY_MAP, type RadarDim } from '@/lib/personalities';
import type { AnswerSignal } from '@/lib/resultSignal';

export type ProbeCase = {
  cal: string[];
  /** 英文雷达 key → 0–100 */
  radar: Record<string, number>;
  path: string[];
};

export const PROBE_CASES: ProbeCase[] = [
  { cal: ['cal1b','cal2c','cal3b','cal4d','cal5a','cal6a'], radar: { citrus: 90, fresh: 80, woody: 10 }, path: ['清冽','白天'] },
  { cal: ['cal1c','cal2a','cal3a','cal4a','cal5b','cal6c'], radar: { woody: 95, oriental: 80, citrus: 5 }, path: ['深沉','独处夜'] },
  { cal: ['cal1a','cal2b','cal3c','cal4c','cal5c','cal6b'], radar: { gourmand: 90, floral: 70, woody: 5 }, path: ['甜润','约会'] },
  { cal: ['cal1b','cal2a','cal3c','cal4b','cal5b','cal6a'], radar: { fresh: 60, woody: 60 }, path: ['清冽','冬'] },
  { cal: ['cal1c','cal2c','cal3b','cal4d','cal5a','cal6c'], radar: { oriental: 70, citrus: 55 }, path: ['深沉','夏'] },
  { cal: ['cal1a','cal2a','cal3a','cal4a','cal5b','cal6b'], radar: { floral: 85, gourmand: 60 }, path: ['甜润','独处夜'] },
  { cal: ['cal1b','cal2b','cal3a','cal4c','cal5c','cal6a'], radar: { fresh: 50, woody: 40, floral: 40 }, path: ['清淡','四季'] },
  { cal: ['cal1c','cal2b','cal3c','cal4d','cal5b','cal6c'], radar: { woody: 75, oriental: 60, floral: 20 }, path: ['持久','约会'] },
  { cal: ['cal1a','cal2c','cal3b','cal4b','cal5a','cal6b'], radar: { citrus: 75, gourmand: 45 }, path: ['甜润','夏'] },
  { cal: ['cal1b','cal2a','cal3b','cal4a','cal5c','cal6c'], radar: { fresh: 65, oriental: 35 }, path: ['清冽','四季'] },
  { cal: ['cal1c','cal2c','cal3c','cal4c','cal5b','cal6a'], radar: { woody: 55, citrus: 45, floral: 35 }, path: ['深沉','冬'] },
  { cal: ['cal1a','cal2b','cal3a','cal4d','cal5a','cal6b'], radar: { floral: 60, citrus: 60, gourmand: 30 }, path: ['甜润','白天'] },
];

/** 由 fixture 造出与 buildAnswerSignal 结构一致的信号（不读浏览器存储） */
export function probeSignal(index: number, personalityName = '霜冷', seed = 'vid-probe'): AnswerSignal {
  const c = PROBE_CASES[index % PROBE_CASES.length];
  const radar = {} as Record<RadarDim, number>;
  for (const d of RADAR_DIMS) radar[d] = 0;
  for (const [en, v] of Object.entries(c.radar)) {
    const cn = RADAR_KEY_MAP[en];
    if (cn) radar[cn] = v / 100;
  }
  return {
    personalityName,
    radar,
    pathLabels: c.path,
    calChoices: c.cal,
    seed: `${seed}-${index}`,
  };
}

export const PROBE_SIGNALS = (personalityName = '霜冷') =>
  PROBE_CASES.map((_, i) => probeSignal(i, personalityName));
