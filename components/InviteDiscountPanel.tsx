"use client";

/**
 * InviteDiscountPanel —— 付费墙里的「邀请 3 人减 ¥9」抵扣区
 *
 * 从结果页旧内联付费墙抽出（2026-12-02），供 PaymentModal 与页面共用，
 * 避免两处各写一份导致文案/价格分叉。状态由调用方传入（ResultInner 的
 * useInviteStatus + handleCopyInvite），本组件不自己调 hook。
 *
 * ⚠️ 埋点合规：这里的邀请进度不接任何「已被 N 人解锁」伪数据埋点。
 */

export default function InviteDiscountPanel({
  totalCompleted,
  canDiscount,
  savePrice,
  currentPrice,
  copiedInvite,
  onCopyInvite,
}: {
  totalCompleted: number;
  canDiscount: boolean;
  savePrice: string;
  currentPrice: string;
  copiedInvite: boolean;
  onCopyInvite: () => void;
}) {
  if (canDiscount) return null; // 已抵扣：价格已变，不再展示进度

  return (
    <div className="bg-white border border-amber-200 rounded-2xl p-4 mb-4">
      <div className="flex items-center justify-between mb-2">
        <span className="flex items-center gap-1.5" style={{ fontSize: 13 }}>
          <span style={{ fontSize: 14 }} aria-hidden>🎁</span>
          <span className="font-serif font-semibold text-amber-950">邀请好友，立享特惠</span>
        </span>
        <span className="font-serif font-bold text-amber-700" style={{ fontSize: 13 }}>
          {totalCompleted} / 3
        </span>
      </div>
      <div
        className="w-full rounded-full overflow-hidden mb-2"
        style={{ background: "rgba(194,65,12,0.12)", height: 6 }}
        role="progressbar"
        aria-valuenow={Math.min(totalCompleted, 3)}
        aria-valuemin={0}
        aria-valuemax={3}
      >
        <div
          className="h-full rounded-full transition-all duration-700 bg-gradient-to-r from-amber-600 to-amber-800"
          style={{ width: `${Math.min((totalCompleted / 3) * 100, 100)}%` }}
        />
      </div>
      <p className="text-amber-700 text-left mb-3" style={{ fontSize: 12, lineHeight: 1.6 }}>
        {totalCompleted === 0 ? (
          <>邀请 <strong className="text-amber-950">3 位</strong> 好友完成测试，立减 <strong className="text-amber-950">¥{savePrice}</strong> 实付 <strong className="text-amber-950">¥{currentPrice}</strong></>
        ) : (
          <>已邀请 <strong className="text-amber-950">{totalCompleted}</strong> 位，再邀请 <strong className="text-amber-950">{3 - totalCompleted}</strong> 位 解锁 <strong className="text-amber-950">¥{currentPrice}</strong></>
        )}
      </p>
      <button
        onClick={onCopyInvite}
        className="w-full bg-amber-50 border border-amber-700 text-amber-800 rounded-full active:scale-[0.98] transition-transform"
        style={{ fontSize: 14, padding: "12px 0" }}
        aria-label="复制邀请链接，邀请 3 位好友完成测试后抵扣 9 元"
      >
        {copiedInvite
          ? "已复制邀请链接 ✓"
          : `立即邀请好友（还需 ${3 - totalCompleted} 位）`}
      </button>
    </div>
  );
}
