'use client';

import { useMemo, useState } from 'react';
import ResultFeatureLinks from './ResultFeatureLinks';
import MemorySceneSection from './MemorySceneSection';

import {
  getHiddenFace,
  getScentBlueprint,
  getPerfumeDetails,
  getContrastScent,
  getUsageGuide,
  getPersonality,
  RADAR_DIMS,
  RADAR_DIM_LABELS,
  type RadarDim,
  type PerfumeDetail,
  type ContrastScent,
  type ScentAdvice,
  type UsageTip,
} from '@/lib/personalities';
import PerfumeBottle from '@/components/PerfumeBottle';
import RadarChart from '@/components/RadarChart';
import UnlockDeepText from '@/components/UnlockDeepText';
import CollapsibleBlock from '@/components/CollapsibleBlock';
import CollapsibleSection from '@/components/CollapsibleSection';
import ResultSectionNav, { type NavStatus } from '@/components/ResultSectionNav';
import { isPromoFree, getPromoRemainingMs } from '@/lib/payment';
import { SECTIONS } from '@/lib/resultSections';
import { getDynamicCardQuote } from '@/lib/resultCopy/cards';
import { getResultCopy, GUIDE_MODULES } from '@/lib/resultCopy';
import { ScentPreferenceBar } from '@/components/ScentPreferenceBar';
import SaveCardButton from '@/components/SaveCardButton';

export const FAMILY_COLORS: Record<string, string> = {
  木质: '#5C3A24',
  花香: '#C8849E',
  柑橘: '#E8A13A',
  清新: '#6B9E8A',
  东方: '#8B5E3C',
  美食: '#D9773E',
};

export const FAMILY_BG: Record<string, string> = {
  木质: 'rgba(92,58,36,0.08)',
  花香: 'rgba(200,132,158,0.10)',
  柑橘: 'rgba(232,161,58,0.10)',
  清新: 'rgba(107,158,138,0.10)',
  东方: 'rgba(139,94,60,0.10)',
  美食: 'rgba(217,119,62,0.10)',
};

/** 截断香调列表：用 / 分割后保留前 N 项，超出部分加省略号 */
function truncateNotes(notes: string, max: number): string {
  const parts = notes.split(/[/\s·]+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length <= max) return parts.join(' / ');
  return parts.slice(0, max).join(' / ') + ' …';
}

export function detectFamily(direction: string, notes: string | string[]): string {
  const noteText = Array.isArray(notes) ? notes.join(' ') : notes;
  const text = `${direction} ${noteText}`;
  const order = ['木质', '东方', '花香', '美食', '柑橘', '清新'];
  for (const k of order) if (text.includes(k)) return k;
  return '木质';
}

export default function UnlockedContent({
  personalityName,
  radarData,
  shareLink,
  justPaid = false,
  perfumes: providedPerfumes,
  friendHref = '/friend',
}: {
  personalityName: string;
  radarData: Record<RadarDim, number>;
  shareLink: string;
  justPaid?: boolean;
  perfumes?: PerfumeDetail[];
  /** 可带 ?inv= 邀请参数；完整版页也必须传，避免从完整版页点「香气契合」丢裂变闭环 */
  friendHref?: string;
}) {
  const personality = useMemo(() => getPersonality(personalityName), [personalityName]);
  // 表达层文案：真实答题信号驱动；无信号（demo/SSR/清缓存）自动回落到静态表
  const resultCopy = useMemo(() => getResultCopy(personalityName), [personalityName]);
  const perfumes = useMemo(
    () => providedPerfumes ?? getPerfumeDetails(personalityName),
    [providedPerfumes, personalityName]
  );
  const hidden = useMemo(() => getHiddenFace(personalityName), [personalityName]);
  const blueprint = useMemo(() => ({ ...getScentBlueprint(personalityName), signature: resultCopy.blueprintSignature }), [personalityName, resultCopy]);
  const contrast = useMemo(() => ({ ...getContrastScent(personalityName), why: resultCopy.contrastWhy }), [personalityName, resultCopy]);
  // A 组卖点：反差香卡导出（属解锁内容 —— 付费后才有东西可晒，不作免费物料发放）
  const contrastParams = useMemo(
    () => new URLSearchParams({ scene: 'contrast', name: personalityName }),
    [personalityName]
  );
  // 场景/图标沿用 getUsageGuide，文案改由答题信号编排（同屏 4 块各自独立成句）
  const guide = useMemo(
    () => getUsageGuide(personalityName).map((tip, i) => ({ ...tip, text: resultCopy[GUIDE_MODULES[i]] ?? tip.text })),
    [personalityName, resultCopy]
  );

  const radarGrid = useMemo(
    () =>
      RADAR_DIMS.map((dim) => ({
        dim,
        value: Math.round((radarData[dim] ?? 0) * 100),
      })),
    [radarData]
  );

  const contrastMatch = useMemo(() => {
    const self = Object.values(radarData).map((v) => v ?? 0);
    // 反差香匹配度：越远越“冒险”，显示 55–72%
    const avg = self.reduce((a, b) => a + b, 0) / self.length;
    return Math.min(72, Math.max(55, Math.round((1 - avg) * 100)));
  }, [radarData]);

  const descriptionParagraphs = useMemo(() => {
    return personality.description
      .split(/(?<=[。！？])/g)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [personality.description]);
  // 限免期的常驻状态原本独占一整条横幅（约 60px），现在降级成导航条里的一枚徽章。
  // 只在客户端算（isPromoFree 依赖 Date.now()），避免 SSR/CSR 文案不一致。
  const navStatus = useMemo<NavStatus>(() => {
    if (typeof window === "undefined") return null;
    if (!isPromoFree()) return null;
    const days = Math.floor(getPromoRemainingMs() / 86400000);
    return { label: days > 0 ? `限免 ${days} 天` : "限免中", tone: "promo" as const };
  }, []);

  return (
    // 间距单一来源：容器不再用 space-y（会与子块自带的 mb 叠加）。
    // 区块间主力值 mb-10（xl）；语义簇内的附属块用 mb-6（lg，见下方雷达图 section）。
    // 气味底稿 section 不加 mb；末尾由 ResultFeatureLinks 的 mb-14 + 父容器 pb-20 兜底
    //（与免费页同一套组合，两页底部留白对称）。
    <div className="animate-fadeIn">
      {justPaid && (
        <div
          className="shimmer mx-6 mb-10 rounded-lg px-5 py-3 flex items-center gap-3"
          style={{ background: 'linear-gradient(120deg,#8B5E3C,#C4956A,#8B5E3C,#C4956A,#8B5E3C)' }}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-800 text-sm font-bold">
            ✓
          </span>
          <span className="text-sm font-medium tracking-wide text-amber-50">
            完整版已解锁 · 你的香气真相，尽在以下
          </span>
        </div>
      )}

      <ResultSectionNav status={navStatus} />

      {/* ── 香气光谱：雷达图 ──
          解析金句作为语义簇内附属块挂在 section 内部（与免费态结构一致），
          故 section 用 mb-6（lg），而非区块间的 mb-10（xl） */}
      <section id="sec-spectrum" className="px-6 mb-6 scroll-mt-16" aria-label="香气光谱">
        <h3
          className="font-serif text-amber-950 text-center mb-2 text-2xl"
        >
          {SECTIONS.spectrum.title}
        </h3>
        <p className="text-center text-amber-700 mb-4" style={{ fontSize: '13px' }}>
          六个维度 · 勾勒你独有的气质坐标
        </p>
        <div className="flex justify-center">
          <RadarChart values={radarData} size={260} />
        </div>
        {/* 无障碍文字版 */}
        <ul className="sr-only">
          {Object.entries(radarData).map(([dim, val]) => (
            <li key={dim}>{RADAR_DIM_LABELS[dim] ?? dim}：{Math.round((val ?? 0) * 100)}%</li>
          ))}
        </ul>

        {/* ━━━ 解析金句（雷达图语义簇内的附属块）━━━ */}
        <div className="mt-6 mb-6 text-center">
          <p className="font-serif text-amber-700/80 italic leading-7" style={{ fontSize: '14px' }}>
            {resultCopy.parseQuote}
          </p>
        </div>
      </section>

      {/* ── 令人心动的瞬间 ── */}
      <MemorySceneSection
          personalityName={personalityName}
          perfume={perfumes.find(p => p.role === 'signature')}
        />

      {/* ━━━ 本命香水 ━━━ */}
      <section id="sec-perfume" className="px-6 mb-10 scroll-mt-16" aria-label="本命香水推荐">
        <div className="flex items-center justify-center gap-3 mb-6">
          <span className="h-px w-6 bg-amber-400" />
          <h2 className="font-serif text-xl font-medium text-amber-950">{SECTIONS.perfume.title}</h2>
          <span className="h-px w-6 bg-amber-400" />
        </div>
        <p className="text-center text-amber-700 mb-6" style={{ fontSize: '14px' }}>
          三支香气，与你的灵魂产生共振
        </p>
        {/* hscroll-fade-r：横滑列表在视口边缘的右侧渐隐，避免下一张卡被硬切在半句文案中间 */}
        <div className="flex gap-3.5 overflow-x-auto no-scrollbar px-1 hscroll-fade-r">
          {perfumes.map((p, cardSlot) => (
            <PerfumeCard key={p.name} perfume={p} direction={personality.direction} personalityName={personalityName} cardSlot={cardSlot} />
          ))}
        </div>
      </section>

      {/* ━━━ 性格解读 ━━━ */}
      <section id="sec-personality" className="px-6 mb-10 scroll-mt-16" aria-label="性格解读">
        <div className="flex items-center justify-center gap-3 mb-6">
          <span className="h-px w-6 bg-amber-400" />
          <h2 className="font-serif text-xl font-medium text-amber-950">{SECTIONS.personality.title}</h2>
          <span className="h-px w-6 bg-amber-400" />
        </div>
        <div className="space-y-4">
            {descriptionParagraphs.map((para, i) => (
              <p
                key={i}
                className="text-amber-800"
                style={{ fontSize: '16px', lineHeight: 1.75 }}
              >
                {para}
              </p>
            ))}
          </div>
        <div className="flex items-center justify-center gap-2 mt-6">
          <span className="h-px w-5 bg-amber-400" />
          <span className="w-1 h-1 rounded-full bg-amber-400" />
          <span className="h-px w-5 bg-amber-400" />
        </div>
      </section>

      {/* ━━━ 用香哲学 ━━━ */}
      <section id="sec-philosophy" className="px-6 mb-10 scroll-mt-16" aria-label="用香哲学">
        <div className="flex items-center justify-center gap-3 mb-6">
          <span className="h-px w-6 bg-amber-400" />
          <h2 className="font-serif text-xl font-medium text-amber-950">{SECTIONS.philosophy.title}</h2>
          <span className="h-px w-6 bg-amber-400" />
        </div>
        <p
          className="text-amber-800 italic text-center mb-6"
          style={{ fontSize: '16px', lineHeight: 1.75 }}
        >
          {resultCopy.philosophy}
        </p>
        <CollapsibleBlock collapsedHeight={112} moreLabel="查看各场合用法">
          <div className="space-y-3">
            {guide.map((g) => (
              <UsageCard key={g.scene} tip={g} />
            ))}
          </div>
        </CollapsibleBlock>
      </section>

      {/* ━━━ 香调偏好 ━━━ */}
      <section id="sec-preference" className="px-6 mb-10 scroll-mt-16" aria-label="香调偏好">
        <div className="flex items-center justify-center gap-3 mb-6">
          <span className="h-px w-6 bg-amber-400" />
          <h2 className="font-serif text-xl font-medium text-amber-950">{SECTIONS.preference.title}</h2>
          <span className="h-px w-6 bg-amber-400" />
        </div>
        <div className="mb-6">
          <ScentPreferenceBar
            data={Object.fromEntries(radarGrid.map(({ dim, value }) => [dim, value]))}
            dimLabels={RADAR_DIM_LABELS}
          />
        </div>
        <div className="flex items-center justify-center gap-2 mb-4">
          <span className="h-px w-8 bg-amber-400" />
        </div>
        <CollapsibleSection title="推荐探索方向" moreLabel="展开">
        <ul className="space-y-2">
          <li className="text-sm text-amber-800" style={{ lineHeight: 1.7 }}>
            · {RADAR_DIM_LABELS[getTopDimName(radarData)] ?? getTopDimName(radarData)} 是你的舒适区
          </li>
          <li className="text-sm text-amber-800" style={{ lineHeight: 1.7 }}>
            · {resultCopy.explore1}
          </li>
          <li className="text-sm text-amber-800" style={{ lineHeight: 1.7 }}>
            · {resultCopy.explore2}
          </li>
        </ul>
        </CollapsibleSection>
      </section>

      {/* ━━━ 关系解读 ━━━ */}
      <section id="sec-relation" className="px-6 mb-10 scroll-mt-16" aria-label="关系解读">
        <div className="flex items-center justify-center gap-3 mb-6">
          <span className="h-px w-6 bg-amber-400" />
          <h2 className="font-serif text-xl font-medium text-amber-950">{SECTIONS.relation.title}</h2>
          <span className="h-px w-6 bg-amber-400" />
        </div>
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="bg-white border border-amber-100 rounded-xl p-4">
            <h4 className="font-serif text-sm font-medium text-amber-950 mb-2">初次见面</h4>
            <p className="text-sm text-amber-800 leading-relaxed">
              {resultCopy.firstMeeting}
            </p>
          </div>
          <div className="bg-white border border-amber-100 rounded-xl p-4">
            <h4 className="font-serif text-sm font-medium text-amber-950 mb-2">亲密关系</h4>
            <p className="text-sm text-amber-800 leading-relaxed">
              {resultCopy.intimateRelation}
            </p>
          </div>
        </div>
        <p className="text-sm text-amber-800 leading-relaxed">
          <span className="font-serif font-medium text-amber-950">香气建议：</span>
          {resultCopy.relationAdvice}
        </p>
        {/* F3：更深一层（离线生成，查不到就不渲染；整体收起，提示行挂 AI 标识） */}
        <CollapsibleSection title="更深一层" moreLabel="展开" aiGenerated>
          <UnlockDeepText personality={personalityName} block="relation" inCollapsible />
        </CollapsibleSection>
      </section>

      {/* ── 隐藏人格面：深色杂志区块 ── */}
      <section
        id="sec-hidden"
        className="mx-6 mb-10 rounded-3xl p-8 animate-blurReveal scroll-mt-16"
        style={{ background: '#3D2817', color: '#FAF3EA' }}
        aria-label="隐藏人格面"
      >
        <p
          className="uppercase text-center mb-3"
          style={{ fontSize: '10px', letterSpacing: '0.3em', color: '#D4A574' }}
        >
          HIDDEN SIDE
        </p>
        <h3
          className="font-serif text-center font-medium mb-3"
          style={{ fontSize: '22px', color: '#D4A574' }}
        >{SECTIONS.hidden.title}</h3>
        <div className="flex items-center justify-center gap-2 mb-6">
          <span className="h-px w-5" style={{ background: '#D4A574' }} />
          <span className="w-1 h-1 rounded-full" style={{ background: '#D4A574' }} />
          <span className="h-px w-5" style={{ background: '#D4A574' }} />
        </div>
        <p
          className="leading-relaxed mb-6"
          style={{ fontSize: '15px', lineHeight: 1.75, color: 'rgba(212,165,116,0.9)' }}
        >
          {resultCopy.hiddenFace}
        </p>
        <div className="flex flex-wrap gap-2 mb-6">
          {hidden.traits.map((t) => (
            <span
              key={t}
              className="text-xs px-3 py-1.5 rounded-full"
              style={{ background: 'rgba(212,165,116,0.12)', color: '#D4A574' }}
            >
              {t}
            </span>
          ))}
        </div>
        <div
          className="rounded-xl p-4 text-center"
          style={{
            background: 'rgba(212,165,116,0.10)',
            border: '0.5px solid rgba(212,165,116,0.3)',
          }}
        >
          <p style={{ fontSize: '14px', color: '#D4A574' }}>
            试着这周做一件“不像你”的事
          </p>
        </div>
        {/* F3：更深一层（墨底配色，整体收起） */}
        <CollapsibleSection title="更深一层" moreLabel="展开" tone="dark" aiGenerated>
          <UnlockDeepText personality={personalityName} block="hidden" tone="dark" inCollapsible />
        </CollapsibleSection>
      </section>

      {/* ━━━ 反差香 ━━━ */}
      <section id="sec-contrast" className="px-6 mb-10 scroll-mt-16" aria-label="反差香">
        <div className="flex items-center justify-center gap-3 mb-6">
          <span className="h-px w-6 bg-amber-400" />
          <h2 className="font-serif text-xl font-medium text-amber-950">{SECTIONS.contrast.title}</h2>
          <span className="h-px w-6 bg-amber-400" />
        </div>
        <p className="text-center text-amber-700 mb-4" style={{ fontSize: '14px' }}>
          你不会选，但值得试
        </p>
        <div className="flex justify-center">
          <ContrastCard contrast={contrast} match={contrastMatch} direction={personality.direction} />
        </div>
        {/* F3：更深一层（为什么需要一支「不像自己」的香，整体收起） */}
        <CollapsibleSection title="更深一层" moreLabel="展开" aiGenerated>
          <UnlockDeepText personality={personalityName} block="contrast" inCollapsible />
        </CollapsibleSection>
        {/* A 组卖点：反差香卡导出（墨底「你的反面」，解锁后才可见） */}
        <div className="mt-4">
          <SaveCardButton
            params={contrastParams}
            filename={`Crush香鉴-${personalityName}-反差香卡.png`}
            label="保存反差香卡 →"
            variant="outline"
          />
        </div>
      </section>

      {/* ━━━ 气味底稿 ━━━ */}
      {/* 最后一个直接子块：不加 mb，末尾间距由父容器 pb-20 兜底 */}
      <section id="sec-blueprint" className="px-6 scroll-mt-16" aria-label="气味底稿">
        <div className="flex items-center justify-center gap-3 mb-6">
          <span className="h-px w-6 bg-amber-400" />
          <h2 className="font-serif text-xl font-medium text-amber-950">{SECTIONS.blueprint.title}</h2>
          <span className="h-px w-6 bg-amber-400" />
        </div>
        <p className="text-center text-amber-700 mb-6" style={{ fontSize: '14px' }}>
          你的专属香方起点
        </p>
        <BlueprintRows blueprint={blueprint} />
        <p
          className="mt-6 flex items-start gap-2 text-sm text-amber-700 leading-relaxed"
          style={{ lineHeight: 1.7 }}
        >
          <span>💡</span>
          <span>你可以带着这份底稿去香水店，让调香师帮你找到最接近的那一支。</span>
        </p>
        {/* F3：更深一层（怎么用这份底稿，而不是它包含什么） */}
        <div className="mt-2">
          <CollapsibleSection title="更深一层" moreLabel="展开" aiGenerated>
            <UnlockDeepText personality={personalityName} block="blueprint" inCollapsible />
          </CollapsibleSection>
        </div>
      </section>

      {/* ── 四个功能入口归位到页面底部，与免费页对称；friendHref 带上邀请参数 ── */}
      <ResultFeatureLinks friendHref={friendHref} source="full" />
    </div>
  );
}

function getTopDimName(radarData: Record<RadarDim, number>): string {
  return RADAR_DIMS.reduce((a, b) => ((radarData[a] ?? 0) > (radarData[b] ?? 0) ? a : b));
}

/** 三调分层色阶：前调（浅）→ 中调（中）→ 后调（深），每个 chip 不同色调 */
const TIER_PALETTE: Record<'top' | 'heart' | 'base', { label: string; bg: string; text: string; labelColor: string }> = {
  top:   { label: '前', bg: '#F8EFD9', text: '#9A7B4E', labelColor: '#B8956A' }, // 浅金
  heart: { label: '中', bg: '#EFD9B8', text: '#8B5E3C', labelColor: '#9A6E3F' }, // 中琥珀
  base:  { label: '后', bg: '#D4A574', text: '#FBF6EE', labelColor: '#FAEEDA' }, // 深金
};

function NoteTier({
  tier,
  notes,
}: {
  tier: 'top' | 'heart' | 'base';
  notes: string[];
}) {
  const palette = TIER_PALETTE[tier];
  const isDeep = tier === 'base';
  return (
    <div className="flex items-center gap-2">
      {/* 左侧等级标 */}
      <span
        className="inline-flex items-center justify-center font-serif shrink-0"
        style={{
          width: '16px',
          height: '16px',
          borderRadius: '50%',
          background: palette.bg,
          color: palette.labelColor,
          fontSize: '10px',
          fontWeight: 600,
        }}
        aria-label={`${palette.label}调`}
      >
        {palette.label}
      </span>
      {/* chip 列表 */}
      <div className="flex flex-wrap gap-1.5 flex-1">
        {notes.map((note) => (
          <span
            key={note}
            className="inline-block font-serif"
            style={{
              fontSize: '11px',
              padding: '3px 8px',
              borderRadius: '10px',
              background: palette.bg,
              color: palette.text,
              fontWeight: isDeep ? 500 : 400,
              border: isDeep ? 'none' : '0.5px solid rgba(154,123,78,0.18)',
            }}
          >
            {note}
          </span>
        ))}
      </div>
    </div>
  );
}

function PerfumeCard({ perfume, direction, personalityName, cardSlot }: { perfume: PerfumeDetail; direction: string; personalityName: string; cardSlot: number }) {
  const family = detectFamily(direction, perfume.top);
  const color = FAMILY_COLORS[family];
  const bg = FAMILY_BG[family];
  // 展示角色用 role（方案 B：本命香可能来自 advanced 池，tier 是真实档位）
  const tierLabel =
    perfume.role === 'signature' ? '本命香' : perfume.role === 'advanced' ? '进阶香' : '尝试香';
  const isSignature = perfume.role === 'signature';

  return (
    <article
      className="flex-none text-center p-5 rounded-2xl"
      style={{
        width: '200px',
        background: '#FDF8F3',
        border: isSignature ? '1.5px solid #BA7517' : '0.5px solid #D3D1C7',
      }}
      aria-label={`${tierLabel}：${perfume.name}`}
    >
      <span
        className="inline-block text-xs px-2.5 py-1 rounded-full mb-3"
        style={{ background: '#FAEEDA', color: '#8B5E3C' }}
      >
        {tierLabel}
      </span>
      {perfume.match > 0 && (
        <span className="inline-block text-xs px-2 py-0.5 rounded-full ml-1.5 mb-3" style={{ background: '#F5EDE0', color: '#8B5E3C' }}>
          匹配 {perfume.match}%
        </span>
      )}
      <div
        className="w-full h-[120px] rounded-2xl flex items-center justify-center mb-3"
        style={{ background: bg }}
      >
        <PerfumeBottle className="w-14 h-[90px]" stroke={color} />
      </div>
      <div className="font-serif font-medium text-amber-950 mb-1" style={{ fontSize: '16px' }}>
        {perfume.brand}
      </div>
      <div className="text-amber-800 mb-2" style={{ fontSize: '14px' }}>
        {perfume.name}
      </div>

      {/* 三调分层展示：渐进式色阶 + chip 药丸 */}
      <div className="space-y-2 mb-3">
        <NoteTier tier="top" notes={perfume.top} />
        <NoteTier tier="heart" notes={perfume.heart} />
        <NoteTier tier="base" notes={perfume.base} />
      </div>

      {/* 香调族 */}
      <div className="text-amber-600 mb-2" style={{ fontSize: '12px' }}>
        {family}调
      </div>

      {/* 价格区间 */}
      <div className="text-amber-500 mb-2" style={{ fontSize: '11px' }}>
        {perfume.priceRange}
      </div>

      {/* 扩散力 + 留香 */}
      <div className="flex justify-center gap-3 mb-3" style={{ fontSize: '10px', color: '#8B6F5C' }}>
        <span>扩散 {'●'.repeat(perfume.intensity)}{'○'.repeat(5 - perfume.intensity)}</span>
        <span>留香 {'●'.repeat(perfume.longevity)}{'○'.repeat(5 - perfume.longevity)}</span>
      </div>

      <p
        className="italic text-amber-700 leading-snug"
        style={{
          fontSize: '13px',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {getDynamicCardQuote(personalityName, perfume.name, perfume.quote, cardSlot)}
      </p>
    </article>
  );
}

function UsageCard({ tip }: { tip: UsageTip }) {
  return (
    <div className="bg-white border border-amber-100 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-1">
        <span style={{ fontSize: '18px' }}>{tip.icon}</span>
        <h4 className="font-sans text-sm font-medium text-amber-950">{tip.scene}</h4>
      </div>
      <p className="text-sm text-amber-800 leading-relaxed">{tip.text}</p>
    </div>
  );
}

function ContrastCard({
  contrast,
  match,
  direction,
}: {
  contrast: ContrastScent;
  match: number;
  direction: string;
}) {
  const family = detectFamily(direction, contrast.notes);
  return (
    <article
      className="text-center p-6 rounded-2xl"
      style={{ width: '260px', background: '#FDF8F3', border: '0.5px solid #D3D1C7' }}
    >
      <div
        className="w-full h-[120px] rounded-2xl flex items-center justify-center mb-4"
        style={{ background: FAMILY_BG[family] }}
      >
        <PerfumeBottle className="w-14 h-[90px]" stroke={FAMILY_COLORS[family]} />
      </div>
      {/* 品牌小标签（在产品名上方，与 PerfumeCard 风格一致） */}
      <div
        className="font-serif font-medium text-amber-950 mb-1"
        style={{ fontSize: '14px' }}
      >
        {contrast.brand}
      </div>
      {/* 产品名（短名自动拼接 brandCn/brand 增强识别） */}
      <h4
        className="font-serif text-amber-800 mb-2"
        style={{ fontSize: contrast.name.length <= 2 ? '20px' : '18px', fontWeight: 500 }}
      >
        {contrast.name.length <= 2
          ? `${contrast.brand} · ${contrast.name}`
          : contrast.name}
      </h4>
      {/* 香调截断（最多前 4 项，避免长列表压垮卡片） */}
      <p className="text-xs text-amber-700 mb-3" style={{ lineHeight: 1.5 }}>
        {truncateNotes(contrast.notes, 4)}
      </p>
      <p
        className="italic text-amber-800 leading-relaxed mb-4"
        style={{ fontSize: '14px' }}
      >
        {contrast.why}
      </p>
      <span
        className="inline-block text-xs px-3 py-1.5 rounded-full"
        style={{ background: '#F8EDD8', color: '#8B5E3C' }}
      >
        冒险匹配度：{match}%
      </span>
    </article>
  );
}

function BlueprintRows({ blueprint }: { blueprint: { top: string; heart: string; base: string; signature: string } }) {
  const rows = [
    { label: '前调', value: blueprint.top },
    { label: '中调', value: blueprint.heart },
    { label: '后调', value: blueprint.base },
  ];
  return (
    <div className="space-y-5">
      {rows.map((row) => (
        <div key={row.label}>
          <h4 className="font-serif text-base font-medium text-amber-950 mb-3">{row.label}</h4>
          <div className="flex flex-wrap gap-2">
            {row.value.split('·').map((m) => (
              <span
                key={m}
                className="text-sm px-4 py-2 rounded-lg text-amber-800"
                style={{ background: '#FAEEDA' }}
              >
                {m.trim()}
              </span>
            ))}
          </div>
        </div>
      ))}

      {/* ── 签名调性：拉开间距 + 装饰分隔符 ── */}
      <div className="pt-8 pb-2">
        {/* 装饰：渐隐短线 + 中央金色八角星 + 渐隐短线 */}
        <div className="flex items-center justify-center gap-2.5 mb-6">
          <span
            className="h-px block"
            style={{
              width: '40px',
              background: 'linear-gradient(90deg, transparent 0%, #D4A574 100%)',
            }}
          />
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
            <path
              d="M6 0L7 5L12 6L7 7L6 12L5 7L0 6L5 5L6 0Z"
              fill="#BA7517"
            />
          </svg>
          <span
            className="h-px block"
            style={{
              width: '40px',
              background: 'linear-gradient(90deg, #D4A574 0%, transparent 100%)',
            }}
          />
        </div>

        {/* 签名调性小标签 */}
        <div className="text-center">
          <span
            className="text-amber-600/70 font-sans"
            style={{ fontSize: '11px', letterSpacing: '0.2em' }}
          >
            签名调性
          </span>
          {/* 主文本：衬线大字号，强化仪式感 */}
          <div
            className="font-serif text-amber-950 mt-3"
            style={{ fontSize: '24px', fontWeight: 500, letterSpacing: '0.08em', lineHeight: 1.3 }}
          >
            {blueprint.signature}
          </div>
        </div>
      </div>
    </div>
  );
}

