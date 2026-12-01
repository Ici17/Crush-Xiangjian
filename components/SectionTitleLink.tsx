"use client";

/**
 * SectionTitleLink —— 有交互按钮/横向滚动的区块，只让「标题区」可点跳完整版。
 *
 * 为什么不是整块 FreeBlockLink：本命香卡片里有「查看完整香调档案」「AI 解读」
 * 按钮，香调偏好里有「获取专属用香指南」按钮，且都是 overflow-x-auto 滚动容器；
 * 整块盖透明链接会吃掉按钮点击和横向滚动。所以这两块只把标题区做成链接。
 *
 * 视觉（2026-12-02 加强）：
 *   · 标题行：细金线 + 衬线深墨字 + 细金线（原 › 挪到行动行）
 *   · B 独立行动行：细金线 + 「进入完整版 · 看 deeper 解读 ›」+ 细金线
 *   · › 挂 cx-nudge 微动效（2px 呼吸），reduced-motion 由全局规则降级
 * 全部无底色块 / 无圆角 CTA，与章节标题同一套语言。
 */

import Link from "next/link";
import { track } from "@/lib/analytics";

export default function SectionTitleLink({
  title,
  unlocked,
  onLocked,
}: {
  title: string;
  /** 限免期或已付费 → 直接跳；否则拦截点击改为弹付费窗 */
  unlocked: boolean;
  onLocked: () => void;
}) {
  return (
    <Link
      href="/result/full"
      className="block mb-6"
      aria-label={`${title}，查看完整版`}
      onClick={(e) => {
        if (!unlocked) {
          e.preventDefault();
          onLocked();
        }
        try { track("full_report_open", { source: `result_title:${title}`, unlocked }); } catch { /* ignore */ }
      }}
    >
      {/* 标题行 */}
      <span className="flex items-center justify-center gap-3">
        <span aria-hidden className="h-px w-6 bg-amber-400" />
        <h2 className="font-serif text-xl font-medium text-amber-950">{title}</h2>
        <span aria-hidden className="h-px w-6 bg-amber-400" />
      </span>
      {/* B 独立行动行：明确「这块能点进去」 */}
      <span className="flex items-center justify-center gap-2 mt-2.5">
        <span aria-hidden className="h-px w-8" style={{ background: "var(--cx-border-soft)" }} />
        <span
          className="font-serif"
          style={{ fontSize: 12.5, color: "#8B5E3C", fontWeight: 500, letterSpacing: "0.04em" }}
        >
          进入完整版 · 看 deeper 解读
        </span>
        <span aria-hidden className="cx-nudge" style={{ fontSize: 15, color: "#A8884E", fontWeight: 700 }}>›</span>
        <span aria-hidden className="h-px w-8" style={{ background: "var(--cx-border-soft)" }} />
      </span>
    </Link>
  );
}
