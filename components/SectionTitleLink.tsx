"use client";

/**
 * SectionTitleLink —— 有交互按钮/横向滚动的区块，只让「标题区」可点跳完整版。
 *
 * 为什么不是整块 FreeBlockLink：本命香卡片里有「查看完整香调档案」「AI 解读」
 * 按钮，香调偏好里有「获取专属用香指南」按钮，且都是 overflow-x-auto 滚动容器；
 * 整块盖透明链接会吃掉按钮点击和横向滚动。所以这两块只把标题区做成链接。
 *
 * 视觉与章节标题同源：细金线 + 衬线深墨字 + 细金线，末尾加极淡 › 暗示可点。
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
      className="flex items-center justify-center gap-3 mb-6"
      aria-label={`${title}，查看完整版`}
      onClick={(e) => {
        if (!unlocked) {
          e.preventDefault();
          onLocked();
        }
        try { track("full_report_open", { source: `result_title:${title}`, unlocked }); } catch { /* ignore */ }
      }}
    >
      <span aria-hidden className="h-px w-6 bg-amber-400" />
      <h2 className="font-serif text-xl font-medium text-amber-950">{title}</h2>
      <span aria-hidden className="text-amber-400 text-sm" style={{ fontSize: 13 }}>›</span>
      <span aria-hidden className="h-px w-6 bg-amber-400" />
    </Link>
  );
}
