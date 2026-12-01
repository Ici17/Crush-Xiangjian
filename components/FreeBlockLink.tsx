"use client";

/**
 * FreeBlockLink —— 免费页内容区块的整块点击跳转到完整版页
 *
 * 2026-12-02：用户要求「结果页所有未上锁的区块点击都跳 /result/full，
 * 即使限免期也要跳」。已明确：
 *   · 只加在目前无点击的内容区块（人格揭晓/雷达/路径/本命香/性格/哲学/偏好）
 *   · 已有用途的按钮（分享/朋友/香调档案/AI展开/用香指南/复制邀请）一律保留原逻辑
 *
 * 实现要点（避免嵌套按钮冲突）：
 *   1. 父区块加 className="relative"；本组件渲染一个 absolute inset-0 的 <Link> 垫底
 *   2. 内容层由调用方给 `pointer-events-none`（或本组件包一层），点击穿透到链接
 *   3. 区块内需要保留的按钮，由调用方给 `pointer-events-auto relative z-10` 恢复
 *      —— 这样点按钮走原逻辑、点其余空白处跳完整版
 *   4. z-index 固定为 0，不能盖住 sticky 导航（z-50）与底部固定栏
 *
 * 视觉（2026-12-02 加强）：D 底部整行提示——细金线 + 衬线深墨短句 + ›（cx-nudge 微动效）。
 * 与 CollapsibleBlock 的「展开全文」同一套语言；提示行也在 pointer-events-none 层，
 * 点击穿透到垫底 Link。reduced-motion 由全局规则降级。
 */

import Link from "next/link";
import type { ReactNode } from "react";
import { track } from "@/lib/analytics";

export default function FreeBlockLink({
  children,
  className = "",
  label,
  unlocked,
  onLocked,
  hint = "看完整解读",
}: {
  children: ReactNode;
  className?: string;
  /** 无障碍标签：这个区块点击后会跳完整版 */
  label: string;
  /** 限免期或已付费 → 直接跳；否则拦截点击改为弹付费窗 */
  unlocked: boolean;
  onLocked: () => void;
  /** 底部提示短句（D 方案） */
  hint?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <Link
        href="/result/full"
        className="absolute inset-0 z-0"
        aria-label={`${label}，查看完整版`}
        onClick={(e) => {
          if (!unlocked) {
            e.preventDefault();
            onLocked();
          }
          try {
            track("full_report_open", { source: `result_block:${label}`, unlocked });
          } catch {
            /* 埋点不影响跳转 */
          }
        }}
      />
      <div className="pointer-events-none relative z-10">
        {children}
        {/* D 底部整行提示：与「展开全文」同源的细金线 + 衬线深墨短句 + 微动箭头 */}
        <span className="flex items-center justify-center gap-2 mt-1">
          <span aria-hidden className="h-px w-8" style={{ background: "var(--cx-border-soft)" }} />
          <span
            className="font-serif"
            style={{ fontSize: 12.5, color: "#8B5E3C", fontWeight: 500, letterSpacing: "0.04em" }}
          >
            {hint}
          </span>
          <span aria-hidden className="cx-nudge" style={{ fontSize: 15, color: "#A8884E", fontWeight: 700 }}>›</span>
          <span aria-hidden className="h-px w-8" style={{ background: "var(--cx-border-soft)" }} />
        </span>
      </div>
    </div>
  );
}
