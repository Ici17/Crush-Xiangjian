"use client";

/**
 * CollapsibleSection —— 整块收起 + 小标题展开提示
 *
 * 与 CollapsibleBlock 的区别（两者并存，不要混用）：
 *   · CollapsibleBlock：露出前 N px + 渐隐 + 展开按钮（长文，如用香哲学的场合卡）
 *   · CollapsibleSection：收起时**完全不露内容**，只留一行「小标题 ··· 展开」细线提示
 *
 * 用于 2026-11-30 完整版页折叠改造：
 *   · 香调偏好 > 推荐探索方向（非 AI，标题叫「推荐探索方向」）
 *   · 三处「更深一层」（AI 生成，收起态也必须保留 AiBadge 显式标识）
 *
 * 视觉语言与章节标题同源：细金线 + 衬线深墨小字 + 细 chevron；
 * 无底色 / 无边框 / 无圆角 / 无阴影；命中区由 .tap-44-y 伪元素扩到 44px。
 * 墨底区块（隐藏人格面）传 tone="dark" 换配色。
 */

import { useState, type ReactNode } from "react";
import AiBadge from "./AiBadge";

export default function CollapsibleSection({
  title,
  children,
  moreLabel = "展开",
  lessLabel = "收起",
  tone = "light",
  aiGenerated = false,
}: {
  title: string;
  children: ReactNode;
  moreLabel?: string;
  lessLabel?: string;
  tone?: "light" | "dark";
  /** AI 生成内容：收起态也要挂 AiBadge，合规要求显式标识 */
  aiGenerated?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const dark = tone === "dark";
  const lineColor = dark ? "rgba(212,165,116,0.35)" : "var(--cx-border-soft)";
  const textColor = dark ? "#D4A574" : "#8B5E3C";

  return (
    <div>
      <button
        className="tap-44-y"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          width: "100%",
          margin: 0,
          padding: 0,
          minHeight: 30,
          background: "transparent",
          border: "none",
          cursor: "pointer",
          color: textColor,
          fontFamily: "Noto Serif SC, serif",
          fontSize: "13.5px",
          fontWeight: 500,
          letterSpacing: "0.08em",
        }}
      >
        <span aria-hidden style={{ width: 24, height: 1, background: lineColor }} />
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span>{title}</span>
          {aiGenerated && <AiBadge />}
          <span>{open ? lessLabel : moreLabel}</span>
          <svg
            width="11"
            height="11"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden
            style={{
              transform: open ? "rotate(180deg)" : "none",
              transition: "transform 200ms var(--cx-ease-out)",
            }}
          >
            <path
              d="M2.5 4.5L6 8L9.5 4.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span aria-hidden style={{ width: 24, height: 1, background: lineColor }} />
      </button>
      {open && <div style={{ marginTop: 12 }}>{children}</div>}
    </div>
  );
}
