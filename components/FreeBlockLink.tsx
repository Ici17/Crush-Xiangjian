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
}: {
  children: ReactNode;
  className?: string;
  /** 无障碍标签：这个区块点击后会跳完整版 */
  label: string;
  /** 限免期或已付费 → 直接跳；否则拦截点击改为弹付费窗 */
  unlocked: boolean;
  onLocked: () => void;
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
      <div className="pointer-events-none relative z-10">{children}</div>
    </div>
  );
}
