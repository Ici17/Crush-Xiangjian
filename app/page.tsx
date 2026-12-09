'use client';

import { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { PERSONALITIES, type Personality, getPersonality } from '@/lib/personalities';
import { TOTAL_PERFUMES } from '@/lib/data';
import { ESTIMATED_MINUTES, TOTAL_QUESTION_COUNT } from '@/lib/branchingQuestions';
import { useMyTestStatus, clearMyTestProgress } from '@/lib/useMyTestStatus';
import { encodeInvite } from '@/lib/inviteState';
import { track } from '@/lib/analytics';
import PersonalityIcon from '@/components/PersonalityIcon';
import DailyPanel from '@/components/DailyPanel';
import HomeScentPicker from '@/components/HomeScentPicker';
import { useCopy, pickCopy } from '@/lib/content/useCopy';

/**
 * 顶部三个入口（2026-11-23 用户定名）：
 * 测香 = 13 题人格测试；今日穿香 = 自主标签选香；今日香签 = 每日抽签仪式。
 * hero 与 tab 常驻，下方内容按 mode 切换；顺序即视觉顺序，别在别处再抄一份。
 */
const MODES = [
  { key: 'test', label: '测香' },
  { key: 'scent', label: '今日穿香' },
  { key: 'daily', label: '今日香签' },
] as const;
type HomeMode = (typeof MODES)[number]['key'];

// useLayoutEffect 在 SSR 会告警；服务端退回 useEffect（不执行），客户端仍走 layoutEffect，
// 保证直达 mode 的切换发生在浏览器绘制之前，不多画一帧「测香」内容。
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * 落地页 - 保留设计师品牌符号 + 恢复原始结构,只压缩 hero 高度
 *
 * 设计师品牌符号(已保留):CRUSH FRAGRANCE 文字标 + 上下琥珀色横线
 * - 左上导航:小号,深色
 * - hero 居中大标:大号,浅色(headline 角色)
 * - hero 底部:小号,浅色(呼应顶部)
 *
 * 本轮微调:仅 hero 高度 85vh → 60vh(Adam 反馈"压缩头部尺寸")
 * - 浮动光斑:5 颗(恢复)
 * - 香水瓶尺寸:160×220(恢复)
 * - "Crush / 香鉴" 双行大标题(恢复)
 * - 数据条 16/{TOTAL_PERFUMES}/{TOTAL_QUESTION_COUNT}(三项均动态计算，不再写死)
 * - 16 人格胶囊(保留)
 * - About Section(恢复)
 */

/** 人格主调色:由 direction 字段解析主导香调(零数据改动,语义对应「灵魂香调」) */
function personalityAromaColor(p: Personality): string {
  const d = p.direction;
  const rules: [RegExp, string][] = [
    [/木质|雪松|檀|香根草/, '#8B5E3C'],
    [/玫瑰|花香|白花|鸢尾|紫罗兰|晚香玉|橙花|棉/, '#B56B7A'],
    [/柑橘|橙/, '#D9A441'],
    [/清新|海洋|海盐|芳香|鼠尾草/, '#6B8E5A'],
    [/东方|乌木|沉香|琥珀|藏红花|皮革|焚香/, '#9A4B2E'],
    [/美食|甜|麝香|茶/, '#C08A3E'],
  ];
  for (const [re, color] of rules) {
    if (re.test(d)) return color;
  }
  return '#8B5E3C';
}

/** 品牌符号:上下各一条两端渐变细线 + CRUSH FRAGRANCE 文字(设计师规范 v2) */
function BrandSymbol({
  size = 'sm',
  variant = 'dark',
}: {
  size?: 'sm' | 'lg';
  variant?: 'dark' | 'light';
}) {
  const isLarge = size === 'lg';
  const lineColor = '#D4A574';
  const textColor = variant === 'dark' ? '#2C1810' : '#FAF3EA';

  return (
    <div
      className="flex flex-col items-center w-full"
      style={{ fontFamily: 'Noto Serif SC, serif' }}
    >
      <div
        style={{
          width: '100%',
          height: '0.5px',
          background: `linear-gradient(90deg, transparent 0%, ${lineColor} 30%, ${lineColor} 70%, transparent 100%)`,
          opacity: 0.5,
        }}
        aria-hidden
      />
      <span
        className={isLarge ? 'text-[28px] sm:text-[32px] font-bold' : 'text-[11px] font-medium'}
        style={{
          letterSpacing: '0.45em',
          color: textColor,
          padding: isLarge ? '12px 0' : '8px 0',
          fontWeight: 500,
          marginLeft: '0.45em',
          opacity: 0.85,
        }}
      >
        CRUSH&nbsp;&nbsp;FRAGRANCE
      </span>
      <div
        style={{
          width: '100%',
          height: '0.5px',
          background: `linear-gradient(90deg, transparent 0%, ${lineColor} 30%, ${lineColor} 70%, transparent 100%)`,
          opacity: 0.5,
        }}
        aria-hidden
      />
    </div>
  );
}

/** 落地页 - 回退到原始结构,仅 hero 高度压缩 */
export default function LandingPage() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [selected, setSelected] = useState<Personality>(PERSONALITIES[0]);
  const [mode, setMode] = useState<HomeMode>('test');
  const copy = useCopy(); // L1：后台可配的展示文案；空配置时全部用原静态兜底
  const myStatus = useMyTestStatus();

  // 支持 ?mode=daily（朋友页 / 结果页 / 选香模块的既有链接）、?mode=scent 与 ?mode=test 直达。
  // 白名单解析：任意字符串都不改 mode，避免脏参数把首页切到空白态。
  // ⚠️ 静态预渲染的 SSR HTML 固定输出「测香」内容：layout.tsx 的 head 脚本先打
  // data-home-mode，让 CSS 隐藏测香块、显示对应标题占位；这里在浏览器绘制前同步切 mode
  // 并移除标记，用户不会看到「先出测香再切」的闪现。
  // 注意：刻意不用 useSearchParams —— 它是 CSR bailout hook，会让本页失去静态预渲染。
  useIsomorphicLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const m = new URLSearchParams(window.location.search).get('mode');
    document.documentElement.removeAttribute('data-home-mode');
    // test 也是合法直达值（结果页「测香」入口），与 MODES 白名单保持一致。
    if (m === 'daily' || m === 'scent' || m === 'test') setMode(m);
  }, []);

  // 结果页「今日穿香 / 今日香签」卡片直达时，自动定位到对应功能内容，
  // 不用从 40vh hero 顶部手动下滑。只在首次直达滚一次，手动点 tab 不触发。
  // 同样用 layoutEffect + rAF：滚动发生在首帧绘制前，避免「先看到顶部再跳」。
  // behavior:'auto' 无动画，天然兼容 prefers-reduced-motion，无需另判 matchMedia。
  const didAutoScroll = useRef(false);
  useIsomorphicLayoutEffect(() => {
    if (didAutoScroll.current || typeof window === 'undefined') return;
    const m = new URLSearchParams(window.location.search).get('mode');
    if (m !== 'scent' && m !== 'daily') return;
    if (mode !== m) return; // 等 mode state 更新、内容区渲染出来
    const el = document.getElementById('home-mode-content');
    if (!el) return;
    didAutoScroll.current = true;
    requestAnimationFrame(() => el.scrollIntoView({ behavior: 'auto', block: 'start' }));
  }, [mode]);

  // 吸顶栏两态：首屏透明留住深色 hero，滚动后实心米白挡住后面透上来的内容。
  // ⚠️ 直达 ?mode=scent|daily 时首帧就置实心 + pointer-events-auto，避免自动定位后
  // 第一个点击被透明态容器吞掉（交互侧验收项）；手动点 tab 仍按实际滚动位置判断。
  // passive scroll 监听；transition-colors 由全局 reduced-motion 规则降级。
  const [scrolled, setScrolled] = useState(false);
  useIsomorphicLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const m = new URLSearchParams(window.location.search).get('mode');
    const direct = m === 'scent' || m === 'daily';
    const onScroll = () => setScrolled(direct || window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleOpenSheet = (name: string): void => {
    const found = PERSONALITIES.find((p) => p.name === name);
    setSelected(found ?? PERSONALITIES[0]);
    setIsOpen(true);
  };

  const handleCloseSheet = (): void => setIsOpen(false);

  const handleViewReport = (name: string): void => {
    router.push(`/result?p=${encodeURIComponent(name)}`);
  };

  const handleStartTest = (): void => {
    track('test_start');
    router.push('/question');
  };

  return (
    <main className="bg-cream min-h-screen overflow-x-clip relative">
      {/* ─── SVG Noise Filter ─── */}
      <svg className="hidden" width="0" height="0" aria-hidden>
        <filter id="noise">
          <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
          <feBlend in="SourceGraphic" mode="multiply" result="blend" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.04" />
          </feComponentTransfer>
        </filter>
      </svg>
      <div className="fixed inset-0 pointer-events-none z-50" style={{ filter: 'url(#noise)', mixBlendMode: 'multiply' }} aria-hidden />

      <div className="max-w-[430px] mx-auto relative">
        {/* ─── 1 Top Navigation 已删除(Adam 反馈,CRUSH FRAGRANCE 文字标 + 查看示例报告按钮全部移除) ─── */}

        {/* ─── 顶部通栏 tab：贴边全宽、三段等分、整块金选中（2026-12-10 三方设计评审）───
            三项由 MODES 一处定义，点选即埋 home_tab_view；序号 01/02/03 为 aria-hidden 装饰。
            ⚠️ h-14 + -mb-14 抵消：容器有真实高度让 sticky 生效，却不占文档流，
            40vh hero 与主 CTA 的首屏位置不变（CTA top=561）。
            ⚠️ main 必须用 overflow-x-clip 而非 hidden —— hidden 会创建滚动容器让 sticky 失效。
            ⚠️ 两态：首屏透明（容器 pointer-events-none、米白字 + 浅金线），滚动后实心米白
            （墨字 + #8E7040 图形线）。选中段两态恒为整块金 + 墨字，不随背景反相。
            ⚠️ items-stretch 让按钮撑满 56px，天然满足 44px 热区，无需伪元素扩热区。 */}
        <div
          data-solid={scrolled ? '1' : '0'}
          className={`home-topbar sticky top-0 z-30 h-14 -mb-14 flex items-stretch transition-colors duration-200 ${scrolled ? 'bg-[#FAF3EA] pointer-events-auto' : 'bg-transparent pointer-events-none'}`}
          style={{ borderBottom: `1.5px solid ${scrolled ? '#8E7040' : '#D8BE8E'}` }}
        >
          {MODES.map((m, i) => {
            const active = mode === m.key;
            const inactiveColor = scrolled ? 'rgba(44,24,16,.8)' : 'rgba(250,243,234,.8)';
            return (
              <button
                key={m.key}
                onClick={() => {
                  setMode(m.key);
                  try { track('home_tab_view', { tab: m.key }); } catch { /* 埋点不影响切换 */ }
                }}
                data-home-tab={m.key}
                className="relative flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 border-0 pointer-events-auto"
                style={{
                  fontFamily: 'Noto Sans SC, sans-serif',
                  background: active ? '#A8884E' : 'transparent',
                  borderLeft: i ? `0.5px solid ${scrolled ? 'rgba(168,136,78,.3)' : 'rgba(216,190,142,.35)'}` : 'none',
                }}
                aria-pressed={active}
              >
                <span
                  aria-hidden
                  style={{ fontSize: 11, letterSpacing: '0.2em', color: active ? '#2C1810' : inactiveColor }}
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span
                  style={{
                    fontFamily: 'Noto Serif SC, serif',
                    fontSize: active ? 16 : 13,
                    fontWeight: active ? 700 : 400,
                    color: active ? '#2C1810' : inactiveColor,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {m.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* ─── 2 Atmosphere Hero - 高度 40vh(2026-11-03：让主 CTA 进首屏) ─── */}
        <div
          className="relative w-full animate-fadeIn"
          style={{ height: '40vh', minHeight: 280, animationDelay: '60ms' }}
          aria-label="品牌氛围主视觉"
        >
          {/* 深色渐变背景 */}
          <div
            className="absolute inset-0"
            style={{
              background: 'linear-gradient(180deg, #2C1810 0%, #4A2E1A 70%, #FAF3EA 100%)',
            }}
            aria-hidden
          />

          {/* 浮动光斑(5 颗,恢复) */}
          {[
            { top: '15%', left: '10%', size: 80, color: 'rgba(212,165,116,0.4)', blur: 12, delay: 0 },
            { top: '30%', right: '15%', size: 64, color: 'rgba(212,165,116,0.3)', blur: 10, delay: 1.5 },
            { bottom: '25%', left: '25%', size: 48, color: 'rgba(212,165,116,0.25)', blur: 8, delay: 3 },
            { top: '45%', right: '30%', size: 40, color: 'rgba(139,94,60,0.3)', blur: 6, delay: 2 },
            { bottom: '35%', right: '10%', size: 56, color: 'rgba(212,165,116,0.2)', blur: 10, delay: 0.8 },
          ].map((orb, i) => (
            <motion.div
              key={i}
              className="absolute rounded-full"
              style={{
                top: orb.top,
                left: orb.left,
                right: orb.right,
                bottom: orb.bottom,
                width: orb.size,
                height: orb.size,
                background: `radial-gradient(circle, ${orb.color} 0%, transparent 70%)`,
                filter: `blur(${orb.blur}px)`,
              }}
              animate={{ scale: [1, 1.1, 1], opacity: [0.5, 0.7, 0.5] }}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut', delay: orb.delay }}
              aria-hidden
            />
          ))}

          {/* 居中香水瓶(缩小+下移,远离顶部留白区) */}
          <div
            className="absolute inset-0 flex items-end justify-center px-8"
            style={{ paddingBottom: '64px' }}
          >
            <svg
              style={{ width: '110px', height: '152px' }}
              viewBox="0 0 100 140"
              fill="none"
              aria-hidden
            >
              <rect x="38" y="5" width="24" height="12" rx="3" stroke="#D4A574" strokeWidth="1.5" fill="none" opacity="0.8" />
              <path d="M42 17 L42 30 L38 38 L38 38" stroke="#D4A574" strokeWidth="1.2" fill="none" opacity="0.7" />
              <path d="M58 17 L58 30 L62 38 L62 38" stroke="#D4A574" strokeWidth="1.2" fill="none" opacity="0.7" />
              <defs>
                <linearGradient id="bottleFill" x1="50" y1="38" x2="50" y2="125" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#D4A574" stopOpacity="0.05" />
                  <stop offset="50%" stopColor="#D4A574" stopOpacity="0.15" />
                  <stop offset="100%" stopColor="#8B5E3C" stopOpacity="0.08" />
                </linearGradient>
              </defs>
              <path
                d="M35 38 Q30 50 30 70 Q30 110 50 125 Q70 110 70 70 Q70 50 65 38"
                stroke="#D4A574"
                strokeWidth="1.8"
                fill="url(#bottleFill)"
                opacity="0.9"
              />
              <path d="M42 55 Q50 80 50 105" stroke="#D4A574" strokeWidth="0.8" fill="none" opacity="0.4" />
              <path d="M58 55 Q50 80 50 105" stroke="#D4A574" strokeWidth="0.8" fill="none" opacity="0.4" />
            </svg>
          </div>

          {/* hero 底部品牌符号(小)- 呼应顶部 */}
          <div className="absolute bottom-0 left-0 right-0 px-5 pb-3">
            <BrandSymbol size="sm" variant="light" />
          </div>

          {/* 滚动后（仅功能 tab）把 hero 装饰层整体盖成米白：
              本页内容偏短、maxScroll 不够，hero 会残留在实心吸顶栏下方，
              渐变 / 光斑 / 品牌字会露出来。用不透明遮罩让它融入页面背景，
              比给内容区加 minHeight 更好（后者会在底部撑出一大片空白）。
              首屏与测香 tab 完全不受影响；pointer-events-none 不吃点击。 */}
          <div
            className="absolute inset-0 pointer-events-none transition-opacity duration-200"
            style={{ background: '#FAF3EA', opacity: scrolled && mode !== 'test' ? 1 : 0 }}
            aria-hidden
          />
        </div>

        {mode === 'test' && (<div data-home-test>
        {/* ─── 3 Main Title Area("Crush / 香鉴" 双行) ─── */}
        <div
          className="px-6 pt-6 pb-2 text-center animate-fadeIn"
          style={{ animationDelay: '180ms' }}
        >
          <p
            className="text-amber-800"
            style={{ fontFamily: 'Noto Serif SC, serif', fontSize: '22px', fontWeight: 400, lineHeight: 1.4, letterSpacing: '0.05em', margin: 0 }}
          >
            Crush
          </p>
          <h1
            className="text-amber-950"
            style={{ fontFamily: 'Noto Serif SC, serif', fontSize: '36px', fontWeight: 500, lineHeight: 1.4, letterSpacing: '0.08em', margin: '4px 0 0' }}
          >
            香鉴
          </h1>
          <p
            className="mt-5 text-amber-600"
            style={{ fontFamily: 'Noto Sans SC, sans-serif', fontSize: '15px', lineHeight: 1.8, letterSpacing: '0.04em' }}
          >
            {pickCopy(copy, 'copy.home.hero_subtitle', '每个人身上，都藏着一种独一无二的香气。找到它，就找到了自己。')}
          </p>
        </div>

        {/* ─── 4 Data Strip(压缩视觉占比:字号↓ 间距↓) ─── */}
        <div
          className="flex items-center justify-center px-4 mt-4 animate-fadeIn"
          style={{ animationDelay: '280ms' }}
        >
          <div className="flex items-center gap-0">
            <div className="text-center px-4">
              <span className="block text-amber-950" style={{ fontFamily: 'Noto Serif SC, serif', fontSize: '24px', fontWeight: 500 }}>
                16
              </span>
              <span className="block text-amber-700" style={{ fontFamily: 'Noto Sans SC, sans-serif', fontSize: '12px' }}>
                人格
              </span>
            </div>
            <div className="w-px h-8 bg-amber-300/60" aria-hidden />
            <div className="text-center px-4">
              <span className="block text-amber-950" style={{ fontFamily: 'Noto Serif SC, serif', fontSize: '24px', fontWeight: 500 }}>
                {TOTAL_PERFUMES}
              </span>
              <span className="block text-amber-700" style={{ fontFamily: 'Noto Sans SC, sans-serif', fontSize: '12px' }}>
                香水
              </span>
            </div>
            <div className="w-px h-8 bg-amber-300/60" aria-hidden />
            <div className="text-center px-4">
              <span className="block text-amber-950" style={{ fontFamily: 'Noto Serif SC, serif', fontSize: '24px', fontWeight: 500 }}>
                {TOTAL_QUESTION_COUNT}
              </span>
              <span className="block text-amber-700" style={{ fontFamily: 'Noto Sans SC, sans-serif', fontSize: '12px' }}>
                题
              </span>
            </div>
          </div>
        </div>

        {/* ─── 5 Main CTA Button(脉冲动画) ─── */}
        <div
          className="px-5 mt-5 animate-fadeIn relative"
          style={{ animationDelay: '330ms' }}
        >
          {/* 已测用户:人格胶囊 + 双按钮 */}
          {myStatus.completed && myStatus.personalityName ? (
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-3 py-4 px-5 bg-white rounded-2xl border border-amber-200 shadow-sm">
                <PersonalityIcon name={myStatus.personalityName} className="w-10 h-10 text-amber-600" />
                <div className="text-left">
                  <p className="font-serif text-lg text-amber-950 font-semibold">{myStatus.personalityName}</p>
                  <p className="text-amber-600/70 text-xs">{getPersonality(myStatus.personalityName)?.tagline}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => router.push('/result')}
                  className="flex-1 bg-amber-700 text-white rounded-full py-3 text-sm font-medium hover:bg-amber-800 transition-colors"
                >
                  查看结果 →
                </button>
                <button
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.confirm(`重新测试将清除当前人格「${myStatus.personalityName}」,确定继续?`)) {
                      clearMyTestProgress();
                      router.push('/question');
                    }
                  }}
                  className="flex-1 bg-white border border-amber-300 text-amber-700 rounded-full py-3 text-sm font-medium hover:border-amber-500 transition-colors"
                >
                  重新测试
                </button>
              </div>
            </div>
          ) : (
            <div className="relative">
              {/* 脉冲光环:两层叠加,营造"呼吸"感 */}
              <span
                className="cta-pulse-ring absolute inset-0 rounded-[28px]"
                aria-hidden
              />
              <span
                className="cta-pulse-ring-delayed absolute inset-0 rounded-[28px]"
                aria-hidden
              />
              <button
                onClick={handleStartTest}
                className="cta-shine relative w-full bg-amber-700 text-white rounded-[28px] py-[18px] text-[17px] font-medium border-none cursor-pointer transition-all duration-300 hover:bg-amber-800 hover:shadow-[0_4px_16px_rgba(44,24,16,0.12)] active:scale-[0.98]"
                style={{ fontFamily: 'Noto Sans SC, sans-serif' }}
                aria-label="开始寻找我的本命香"
              >
                开始寻找我的本命香
              </button>
            </div>
          )}
        </div>

        {/* ─── 6 Bottom Small Text(边距↓) ─── */}
        <div
          className="text-center mt-3 pb-3 animate-fadeIn"
          style={{ animationDelay: '390ms' }}
        >
          <span className="text-amber-700 text-[12px]" style={{ fontFamily: 'Noto Sans SC, sans-serif' }}>
            {pickCopy(copy, 'copy.home.cost_line', `${ESTIMATED_MINUTES} 分钟 · 16 种灵魂人格 · 免费`)}
          </span>
        </div>

        {/* 6.5 原「今天穿什么香」已移为顶部「今日穿香」tab（用户要求：
             测香 tab 里不留任何引导，首屏只留测试主链路）。 */}

        {/* ─── 7 16 Personality Capsule Scroll(边缘渐变提示可滑动) ─── */}
        <div
          className="mt-4 animate-fadeIn relative"
          style={{ animationDelay: '470ms' }}
          aria-label="16种人格预览"
        >
          <div
            className="personality-scroll flex gap-2 overflow-x-auto px-4 py-2 scrollbar-none hscroll-fade-r"
            role="list"
          >
            {PERSONALITIES.map((p) => (
              <button
                key={p.name}
                role="listitem"
                onClick={() => handleOpenSheet(p.name)}
                className="shrink-0 w-[104px] bg-cream-dark rounded-2xl border border-amber-100 overflow-hidden text-left cursor-pointer transition-all duration-200 hover:scale-105 hover:shadow-sm flex flex-col"
                aria-label={`了解 ${p.name} 人格`}
              >
                <span className="block h-1.5 w-full" style={{ backgroundColor: personalityAromaColor(p) }} aria-hidden />
                <span className="block px-3 pt-2.5 pb-2.5">
                  <span className="block text-amber-950 text-[15px] font-medium leading-tight" style={{ fontFamily: 'Noto Sans SC, sans-serif' }}>{p.name}</span>
                  <span className="block text-amber-700 text-[11px] leading-snug mt-1 line-clamp-1" style={{ fontFamily: 'Noto Sans SC, sans-serif' }}>{p.tagline}</span>
                </span>
              </button>
            ))}
          </div>
          {/* 右边缘渐变:暗示「可滑动」 */}
          <div
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-12"
            style={{ background: 'linear-gradient(270deg, #FAF3EA 0%, transparent 100%)' }}
            aria-hidden
          />
        </div>

        {/* ─── 8 社会证明:已有 N 人测试 + 头像堆叠 ─── */}
        <div
          className="px-5 mt-6 flex items-center justify-center gap-2.5 animate-fadeIn"
          style={{ animationDelay: '560ms' }}
          // 2026-09-16：原先写死「12,047 人」与「90% 的人说」，属无数据支撑的虚假陈述，
          // 用于品牌合作 / 融资时有合规风险。改为不含具体数字的社交证明。
          // 📌 待 /admin 埋点积累出可信样本后，可在此处展示真实完成人数；
          //    届时需注意本页当前是静态预渲染（○ Static），取数要放在客户端。
          aria-label="用户评价"
        >
          {/* 头像堆叠(静态占位,强调"真实用户参与") */}
          <div className="flex -space-x-2">
            {['#D4A574', '#9A4B2E', '#6B8E5A', '#B56B7A', '#8B5E3C'].map((c, i) => (
              <div
                key={i}
                className="w-7 h-7 rounded-full border-2 border-cream flex items-center justify-center text-[10px] font-bold text-cream"
                style={{ backgroundColor: c, opacity: 0.85 - i * 0.05 }}
                aria-hidden
              >
                {['珊','落','渊','舟','砚'][i]}
              </div>
            ))}
          </div>
          <div className="text-left">
            <p className="text-amber-950 font-serif" style={{ fontSize: '13px', fontWeight: 600, lineHeight: 1.2 }}>
              <span style={{ color: '#B45309' }}>她们都找到了</span>自己的气息
            </p>
            <p className="text-amber-600" style={{ fontSize: '11px', lineHeight: 1.2 }}>
              每一份解读都独一无二
            </p>
          </div>
        </div>

        {/* ─── 9 About Section(边距↓ 内边距↓) ─── */}
        <div
          className="bg-cream px-4 pt-8 pb-12 animate-fadeIn"
          style={{ animationDelay: '680ms' }}
        >
          <div
            className="bg-white rounded-[24px] p-6"
            style={{ boxShadow: '0 2px 8px rgba(44,24,16,0.08)' }}
          >
            <h3
              className="text-amber-950 text-[18px] mb-4"
              style={{ fontFamily: 'Noto Serif SC, serif', fontWeight: 600 }}
            >
              关于测试
            </h3>
            <p
              className="text-amber-700 text-[14px] leading-[1.7]"
              style={{ fontFamily: 'Noto Sans SC, sans-serif' }}
            >
              「Crush 香鉴」融合嗅觉心理学与人格特质理论，通过 {TOTAL_QUESTION_COUNT} 道沉浸式情境题，探索你的感官偏好与内心世界。我们将为你匹配 16 种灵魂人格之一，并找到那支与你共振的本命香。
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <span
                className="bg-cream-dark text-amber-700 rounded-full px-3 py-1 text-[12px]"
                style={{ fontFamily: 'Noto Sans SC, sans-serif' }}
              >
                嗅觉心理学
              </span>
              <span
                className="bg-cream-dark text-amber-700 rounded-full px-3 py-1 text-[12px]"
                style={{ fontFamily: 'Noto Sans SC, sans-serif' }}
              >
                人格特质
              </span>
              <span
                className="bg-cream-dark text-amber-700 rounded-full px-3 py-1 text-[12px]"
                style={{ fontFamily: 'Noto Sans SC, sans-serif' }}
              >
                情境探索
              </span>
            </div>
          </div>
        </div>
      </div>)}

      {/* 静态预渲染的直达占位：带 ?mode=scent|daily 时 head 脚本已打标记，
          CSS 隐藏上面的测香块并显示这里；hydration 后标记被移除，此块自动隐藏。
          刻意放在测香块之外，避免被 display:none 一起藏掉。 */}
      <div data-home-ph aria-hidden />

      </div>

      {/* ─── 今日穿香：独立 tab，不再占测香首屏 ───
          轻量导语 + 选香模块 + 一条回测香的细链（scent 模式下主 CTA 不在首屏，
          用细链兜住转化，不做白底大按钮）。
          内容保持自然高度：不要为消除 hero 残留而加 minHeight/空白占位（底部会留大白），
          残留统一由 hero 内的米白遮罩处理。 */}
      {mode === 'scent' && (
        <div id="home-mode-content" className="pb-10 scroll-mt-16">
          <div className="px-5 pt-5 text-center">
            <div
              style={{
                fontFamily: 'Noto Serif SC, serif',
                fontSize: '18px',
                letterSpacing: '0.16em',
                color: '#2C1810',
              }}
            >
              今 日 穿 香
            </div>
            <p
              className="mt-2 mb-0"
              style={{ fontSize: '12px', color: '#6B5E4C', lineHeight: 1.7 }}
            >
              按此刻的场景与心情，挑一支今天要穿的香
            </p>
          </div>
          <HomeScentPicker />
          <div className="px-5 mt-5 text-center">
            <button
              onClick={() => {
                setMode('test');
                try { track('home_tab_view', { tab: 'test' }); } catch { /* ignore */ }
              }}
              className="tap-44-y"
              style={{
                background: 'transparent',
                border: 'none',
                fontSize: '12px',
                color: '#A8884E',
                cursor: 'pointer',
                fontFamily: 'Noto Sans SC, sans-serif',
                textDecoration: 'underline',
                textUnderlineOffset: '3px',
              }}
            >
              去做 13 题完整测试 →
            </button>
          </div>
        </div>
      )}

      {mode === 'daily' && (
        <div id="home-mode-content" className="scroll-mt-16">
          <DailyPanel />
        </div>
      )}

      {/* ─── 人格 Bottom Sheet(保留 framer-motion) ─── */}
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleCloseSheet}
              aria-hidden
            />
            <motion.div
              className="fixed left-0 right-0 bottom-0 z-40 bg-cream rounded-t-3xl px-6 pt-3.5 max-w-[390px] mx-auto"
              style={{ paddingBottom: 'calc(28px + var(--safe-bottom))' }}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'tween', duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              role="dialog"
              aria-modal="true"
              aria-label={`${selected.name} 人格详情`}
            >
              <div className="w-10 h-1 rounded-full bg-amber-300 mx-auto mb-4" aria-hidden />

              <div
                className="text-center text-amber-500 tracking-wide mb-1.5"
                style={{ fontSize: '12px', fontFamily: 'Noto Sans SC, sans-serif' }}
              >
                {selected.mbti} · {selected.direction}
              </div>

              <div
                className="text-center font-serif font-bold text-amber-950 mb-1.5"
                style={{ fontSize: '24px' }}
              >
                【 {selected.name} 】
              </div>

              <div
                className="text-center text-amber-600 mb-4"
                style={{ fontSize: '14px', fontFamily: 'Noto Sans SC, sans-serif' }}
              >
                {selected.tagline}
              </div>

              <p
                className="text-amber-700/80 mb-5 leading-[1.85]"
                style={{ fontSize: '14px', fontFamily: 'Noto Sans SC, sans-serif' }}
              >
                {selected.description}
              </p>

              <button
                onClick={() => handleViewReport(selected.name)}
                className="block w-full text-center bg-amber-700 text-white rounded-full mb-2.5 border-none cursor-pointer transition-all hover:bg-amber-800"
                style={{ fontSize: '15px', padding: '14px 0', fontFamily: 'Noto Sans SC, sans-serif' }}
                aria-label={`查看 ${selected.name} 示例报告`}
              >
                查看该人格示例报告
              </button>

              <button
                onClick={() => {
                  const inv =
                    myStatus.completed && myStatus.personalityName
                      ? `/friend?inv=${encodeInvite(myStatus.personalityName)}`
                      : '/friend';
                  router.push(inv);
                }}
                className="block w-full text-center bg-white border border-amber-300 text-amber-700 rounded-full mb-2.5 transition-all hover:border-amber-500"
                style={{ fontSize: '15px', padding: '14px 0', fontFamily: 'Noto Sans SC, sans-serif' }}
                aria-label="邀请朋友测契合度"
              >
                邀请朋友测契合度 →
              </button>

              <button
                onClick={handleCloseSheet}
                className="block w-full text-center bg-transparent text-amber-700 py-3 border-none cursor-pointer"
                style={{ fontSize: '14px', fontFamily: 'Noto Sans SC, sans-serif' }}
                aria-label="关闭弹层"
              >
                我已经测过了，查看我的报告 ›
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </main>
  );
}
