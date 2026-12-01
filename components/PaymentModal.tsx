"use client";

import { useState, useEffect } from "react";
import { isWechatBrowser, PRICE_CONFIG, initiatePayment, type PriceKey } from "@/lib/payment";
import { track } from "@/lib/analytics";
import ScarcityStrip from "./ScarcityStrip";
import InviteDiscountPanel from "./InviteDiscountPanel";

// 支付产品 ID 映射已移除;未来接入微信/支付宝/Stripe 时在此登记。

export type PaymentContext = 'full' | 'perfume' | 'preference';

interface PaymentModalProps {
  priceKey: PriceKey;
  context?: PaymentContext;
  onSuccess: (priceKey: PriceKey) => void;
  onClose: () => void;
  /** 付费墙增强（2026-12-02）：稀缺条 + 邀请抵扣。由 ResultInner 传入，
   *  与页面（旧内联墙）共用同一份状态，避免两处价格/文案分叉。 */
  paywall?: {
    totalCompleted: number;
    canDiscount: boolean;
    savePrice: string;
    currentPrice: string;
    copiedInvite: boolean;
    onCopyInvite: () => void;
  };
}

/** 支付弹窗：创建支付会话 → 跳转收银台 → 支付后返回解锁 */
const CONTEXT_COPY: Record<PaymentContext, { title: string; subtitle: string; benefits: string[]; cta: string }> = {
  full: {
    title: '解锁完整版',
    subtitle: '完整报告 · 6 大模块全部解锁',
    benefits: ['隐藏人格面', '反差香推荐', '气味底稿', '用香哲学', '关系解读全篇', '朋友契合度'],
    cta: '去支付',
  },
  perfume: {
    title: '查看完整香调档案',
    subtitle: '3 支本命香水的前中后调、品牌故事与适配场景',
    benefits: ['3 支本命香水完整档案', '前调 · 中调 · 后调解析', '每支香的用香场景', '品牌灵感与香材故事'],
    cta: '解锁查看',
  },
  preference: {
    title: '获取专属用香指南',
    subtitle: '基于你的香气人格 × 雷达偏好，生成 4 个具体用香方向',
    benefits: ['你的香气舒适区分析', '进阶探索方向', '约会 / 办公 / 旅行场景建议', '与本命香的搭配逻辑'],
    cta: '解锁指南',
  },
};

export default function PaymentModal({ priceKey, context = 'full', onSuccess, onClose, paywall }: PaymentModalProps) {
  const config = PRICE_CONFIG[priceKey];
  const ctx = CONTEXT_COPY[context];
  const amountYuan = (config.amount / 100).toFixed(1);
  const originalYuan = (config.originalAmount / 100).toFixed(1);
  const inWechat = isWechatBrowser();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 解锁弹窗曝光（付费漏斗第 2 步）
  useEffect(() => {
    track('pay_modal_open', { context, price: priceKey });
  }, [context, priceKey]);

  // 主动关闭弹窗 —— 付费漏斗内的流失点（2026-09-16 新增）。
  // 支付成功会走 onSuccess 直接卸载组件，不经过这里，所以不会把「成功」记成「关闭」。
  const handleClose = () => {
    track('pay_modal_close', { context, price: priceKey });
    onClose();
  };

  // 点击「去支付」→ 调用预留支付通道(当前未接入,显示敬请期待)
  const handleCheckout = async () => {
    setLoading(true);
    setError(null);
    track('pay_claim', { price: priceKey, context });
    try {
      const res = await initiatePayment({ priceKey });
      if (res.ok) {
        onSuccess(priceKey); // 未来真实支付成功后由后端回调解锁
      } else {
        // 失败分支上报（第 3 批）：付费漏斗此前只有「成功侧」有数据 ——
        // pay_claim 之后的失败完全不可见，漏斗末端的真实流失率被低估。
        setError("支付通道升级中,敬请期待开放 🚧");
        track("error", { scope: "payment", status: "pay_fail" });
      }
    } catch {
      setError("支付通道升级中,敬请期待开放 🚧");
      track("error", { scope: "payment", status: "pay_fail" });
    } finally {
      setLoading(false);
    }
  };

  // 微信内打开：提示用浏览器打开(未来微信支付 JSAPI 需在此处理)
  if (inWechat) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm"
        onClick={handleClose}
        role="dialog"
        aria-modal="true"
        aria-label={`支付 ${config.label}`}
      >
        <div
          className="w-full max-w-[440px] bg-cream rounded-t-3xl p-6 pb-8"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-serif font-bold text-amber-950 text-lg">{ctx.title}</h3>
            <button
              onClick={handleClose}
              className="text-amber-500 text-2xl leading-none w-8 h-8 flex items-center justify-center"
              aria-label="关闭"
            >
              ×
            </button>
          </div>
          <p className="text-amber-600 text-xs mb-4 leading-relaxed">{ctx.subtitle}</p>
          {/* 付费墙：微信内也展示同样内容（避免两分支信息不一致） */}
          <ScarcityStrip />
          {paywall && (
            <InviteDiscountPanel
              totalCompleted={paywall.totalCompleted}
              canDiscount={paywall.canDiscount}
              savePrice={paywall.savePrice}
              currentPrice={paywall.currentPrice}
              copiedInvite={paywall.copiedInvite}
              onCopyInvite={paywall.onCopyInvite}
            />
          )}
          <div className="py-6 text-center">
            <div className="text-4xl mb-3">↗</div>
            <p className="text-amber-800 text-sm leading-relaxed">
              请点击右上角 <span className="font-bold">···</span> →{" "}
              <span className="font-bold">在浏览器打开</span>
              <br />
              支付通道即将开放
            </p>
            <button
              onClick={handleClose}
              className="mt-6 px-5 py-2.5 rounded-full bg-amber-100 text-amber-800 text-sm"
            >
              我知道了
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label={`支付 ${config.label}`}
    >
      <div
        className="w-full max-w-[440px] bg-cream rounded-t-3xl p-6 pb-8 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头部 */}
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-serif font-bold text-amber-950 text-lg">{ctx.title}</h3>
          <button
            onClick={handleClose}
            className="text-amber-500 text-2xl leading-none w-8 h-8 flex items-center justify-center"
            aria-label="关闭"
          >
            ×
          </button>
        </div>

        <p className="text-amber-600 text-xs mb-4 leading-relaxed">{ctx.subtitle}</p>

        {/* 价格展示 */}
        <div className="mb-4 flex items-baseline gap-2">
          <span className="font-serif font-bold text-amber-950" style={{ fontSize: '36px' }}>
            ¥{amountYuan}
          </span>
          {config.originalAmount > config.amount && (
            <span className="text-amber-400 text-sm line-through">¥{originalYuan}</span>
          )}
        </div>

        {/* 权益清单 */}
        <ul className="mb-5 space-y-2">
          {ctx.benefits.map((item) => (
            <li key={item} className="flex items-start gap-2 text-amber-800 text-sm">
              <span className="text-amber-600 font-bold" aria-hidden>✓</span>
              {item}
            </li>
          ))}
        </ul>

        {/* 付费墙：稀缺条（倒计时 + 今日解锁人数，伪数据不接埋点） */}
        <ScarcityStrip />

        {/* 付费墙：邀请 3 人抵扣 ¥9（状态由 ResultInner 传入，单一来源） */}
        {paywall && (
          <InviteDiscountPanel
            totalCompleted={paywall.totalCompleted}
            canDiscount={paywall.canDiscount}
            savePrice={paywall.savePrice}
            currentPrice={paywall.currentPrice}
            copiedInvite={paywall.copiedInvite}
            onCopyInvite={paywall.onCopyInvite}
          />
        )}

        {/* 错误提示 */}
        {error && (
          <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
            {error}
          </div>
        )}

        {/* CTA */}
        <button
          type="button"
          onClick={handleCheckout}
          disabled={loading}
          className="w-full rounded-full py-4 font-semibold text-base text-amber-50 disabled:opacity-60"
          style={{
            background: "linear-gradient(135deg, #b45309, #92400e)",
            fontSize: "16px",
          }}
        >
          {loading ? "跳转支付中…" : `¥${amountYuan} ${ctx.cta}`}
        </button>

        <p className="text-amber-500 text-xs text-center mt-3 leading-relaxed">
          支付通道升级中 · 敬请期待开放
        </p>

        <button
          type="button"
          onClick={handleClose}
          className="w-full text-amber-500 text-sm py-2 mt-2"
        >
          取消
        </button>

        {/* 信任标识
            2026-09-16：原为「🔒支付安全 / 💳合规通道 / 📧7日无忧」，但真实支付尚未接通
            （initiatePayment() 为空实现）、也无退款流程，属误导性承诺，已改为真实表述。
            虚拟内容需明确告知不支持退款。 */}
        <div className="flex items-center justify-center gap-4 mt-4 pt-4 border-t border-amber-100">
          <span className="text-amber-400 text-[11px]">一次性解锁</span>
          <span className="text-amber-400 text-[11px]">解锁后长期可看</span>
          <span className="text-amber-400 text-[11px]">虚拟内容 · 不支持退款</span>
        </div>
      </div>
    </div>
  );
}
