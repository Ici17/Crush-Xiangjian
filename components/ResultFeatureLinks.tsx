"use client";

/**
 * 结果页底部功能入口（四张卡片）：朋友契合度 / 今日穿香 / 今日香签 / 测香。
 *
 * 2026-11-24：免费页原本只有「朋友 + 今日香签」两张手写卡片，完整版页
 * （UnlockedContent）只有「朋友」一张，且两处样式分叉。这里抽成共享组件，
 * 两个 mode 都渲染同一套，避免以后改一处漏一处。
 *
 * 2026-12-03：补齐首页三 tab 的直达入口 —— 原三卡只覆盖「今日穿香 / 今日香签」，
 * 首页的「测香」tab 没有回得去的链接，现追加第四张「测香」卡（/?mode=test）。
 *
 * 路由与首页三 tab 一致（app/page.tsx 的 MODES）：
 *   测香 → /?mode=test   今日穿香 → /?mode=scent   今日香签 → /?mode=daily
 * 三者都在首页 useEffect 的白名单里，直达可用。
 * friendHref 由页面传入（可带 ?inv= 邀请参数），完整版页也必须传，不能丢裂变闭环。
 *
 * ⚠️ 2026-12-03：四张卡一律用原生 <a> + window.location.href 硬导航，不用 next/link。
 * 用户反馈「点击没有跳转到对应页」：客户端软导航可能不重新挂载首页组件，导致首页 ?mode=
 * 的 useEffect 不执行、tab 不切换；且结果页里的 next/link 曾出现 preventDefault 却不导航。
 * href 语义保留（中键/右键可用），埋点仍在点击时上报。
 */

import { track } from "@/lib/analytics";

const ITEMS = [
  {
    key: "friend",
    href: (friendHref: string) => friendHref,
    icon: "💫",
    title: "香气契合 · 测你们的默契",
    sub: "发给 TA 一起测，看看你们的匹配等级",
    bg: "linear-gradient(135deg, #FDF8F3, #FFF9F2)",
  },
  {
    key: "scent",
    href: () => "/?mode=scent",
    icon: "🌿",
    title: "今日穿香 · 按心情挑香",
    sub: "选个场景和心情，挑今天要穿的那支",
    bg: "linear-gradient(135deg, #FFF9F2, #FDF8F3)",
  },
  {
    key: "daily",
    href: () => "/?mode=daily",
    icon: "🎴",
    title: "今日香签 · 看今日三笺",
    sub: "每天三笺，选一支贴合今天心情的气息",
    bg: "linear-gradient(135deg, #FDF8F3, #FFF9F2)",
  },
  {
    key: "test",
    href: () => "/?mode=test",
    icon: "✦",
    title: "测香 · 回首页再测一次",
    sub: "回到测香 tab，从第一题重新出发",
    bg: "linear-gradient(135deg, #FFF9F2, #FDF8F3)",
  },
] as const;

export default function ResultFeatureLinks({
  friendHref = "/friend",
  source,
}: {
  friendHref?: string;
  source: "free" | "full";
}) {
  return (
    <div className="px-6 mb-14 space-y-3" aria-label="更多玩法">
      {ITEMS.map((item) => (
        <a
          key={item.key}
          href={item.href(friendHref)}
          onClick={(e) => {
            // 硬导航而非 next/link：① 整页加载保证首页 ?mode= 的 useEffect 一定执行、tab 一定切对；
            // ② 结果页里的 next/link 曾出现 preventDefault 却不导航（FreePageTeasers 同类坑）。
            e.preventDefault();
            const target = item.href(friendHref);
            try {
              track("result_feature_open", { feature: item.key, source: `result_${source}` });
            } catch {
              /* 埋点失败不影响跳转 */
            }
            window.location.href = target;
          }}
          className="block rounded-2xl border border-amber-200 p-4 active:scale-[0.98] transition-transform hover:shadow-sm"
          style={{ background: item.bg }}
        >
          <div className="flex items-center gap-3">
            <span style={{ fontSize: "22px" }} aria-hidden>
              {item.icon}
            </span>
            <div className="flex-1 text-left">
              <p
                className="font-serif text-amber-950"
                style={{ fontSize: "15px", fontWeight: 500 }}
              >
                {item.title}
              </p>
              <p className="text-amber-600 mt-0.5" style={{ fontSize: "12px" }}>
                {item.sub}
              </p>
            </div>
            <span className="text-amber-400" style={{ fontSize: "18px" }} aria-hidden>
              ›
            </span>
          </div>
        </a>
      ))}
    </div>
  );
}
