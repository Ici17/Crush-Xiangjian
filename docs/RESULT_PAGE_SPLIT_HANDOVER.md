# Crush香鉴 — 结果页两页拆分 + 功能入口 变更说明（开发同步稿）

> 文档版本：v1.0（2026-11-29）
> 对应提交：`2c5d61d`（两页拆分）、`639290e`（三入口共享组件）
> 影响范围：结果页（`/result`）、完整版页（`/result/full`）、首页三 tab 的回流入口
> 状态：已上线，CI / Vercel 均 success

---

## 0. 一句话摘要

把原来「一个 URL 里塞满免费态 + 完整态」的结果页，拆成 **免费页 `/result`（4.4 屏）** 和 **完整版页 `/result/full`（7.2 屏）**；免费页保留明确的内容缺口感，付费内容整体移到独立页；两页底部统一挂「好友契合 / 今日穿香 / 今日香签」三张入口卡。

---

## 1. 为什么要改

| 问题 | 说明 |
|---|---|
| 信息过载 | 原结果页解锁态 9 个 section、约 7.2 屏；限免期（`promoFree`）让所有用户都看到解锁态，等于默认就是大长页 |
| 内容重复 | 性格解读 / 用香哲学 / 香调偏好 / 关系解读在免费态是短版、解锁态是长版，用户从头到尾看两轮相同主题 |
| 付费感弱 | 付费墙内联在同一页，用户感知不到「完整版」是一个独立、更丰富的产物 |

---

## 2. 路由与页面结构

| 路由 | 角色 | 内容 |
|---|---|---|
| `/result` | 免费页 | 人格揭晓 + 六维光谱 + 解析金句 + 心动瞬间 + 本命香（本命清晰，其余两支 blur）+ 性格/哲学/偏好短版 + 分享 + 三张功能入口 + 缺口感区块 + 查看完整版 CTA |
| `/result/full` | 完整版页 | `UnlockedContent` 全部 9 个深度 section（含关系解读两段、隐藏人格面、反差香、气味底稿、AI 解读）+ 三张功能入口 |

**分享 / 回流链接不受影响**：原 `/result?p=...`、`?inv=...`、`?cp=...` 全部继续落在免费页；`/preview` 仍是重定向到 `?demo=1&previewPaid=1` 的演示壳。

---

## 3. 关键实现决策

### 3.1 复用，不复制

`ResultInner` 与 `ResultSkeleton` 从 `app/result/page.tsx` **导出**，完整版页 `app/result/full/page.tsx` 直接 import 并传 `mode: 'free' | 'full'`。

- 状态、人格读取、雷达、推荐、分享链接、支付判定、埋点全部单一来源
- 禁止把 1400 行的 `ResultInner` 复制到完整版页——会导致埋点和分享逻辑分叉

### 3.2 免费页缺口感（产品明确要求）

`components/FreePageTeasers.tsx`：

1. **关系解读收成一句悬念**：「同样一支香，在初见的人与亲近的人鼻子里，是两种模样。」下面是两张模糊锁卡，只露「初见印象 / 亲密时刻」标题
   - ⚠️ 这是**减配**：原来免费页有完整两段（`RelationAdviceSection`），现移到完整版页
2. **隐藏人格面 / 反差香 / 气味底稿**：只露标题 + 一句副文案，正文一律不露
3. **底部 CTA**：限免期「查看完整版 →」直接放行；活动结束后「¥29.9 解锁完整报告 →」走 `PaymentModal`

### 3.3 限免期的坑（已修）

限免期 `isPromoFree()` 为真 → `unlocked === true`。任何「免费页专属」判断**只按 `mode`**，不要叠加 `!unlocked`：

| 位置 | 原写法 | 现写法 | 不改会怎样 |
|---|---|---|---|
| 雷达图 / 本命香区块 | `mode === 'free' && !unlocked` | `mode === 'free'` | 限免期免费页首屏整块消失 |
| 非本命香模糊 | `!unlocked && !isSignature` | `mode === 'free' && !isSignature` | 限免期免费页白送三支完整香调 |
| AdvisorIntent 探针 | `unlocked &&` | `false &&`（不在免费页渲染） | 免费页出现付费用户功能 |

### 3.4 完整版页守卫

`app/result/full/page.tsx` 客户端判定 `isPromoFree() || getPaidLevel() >= 2`，否则 `router.replace('/result')`；判定中渲染骨架，避免未付费内容闪现。

**没有新增明文 bypass 参数**（如 `?paid=1`）——这类参数可被手改绕过。旧的 `?previewPaid=1` 仅用于 `/preview` 演示页。

### 3.5 三张功能入口（共享组件）

`components/ResultFeatureLinks.tsx` 一处定义、两页复用（`source="free" | "full"`）：

| 卡片 | 标题 | href |
|---|---|---|
| 💫 | 香气契合 · 测你们的默契 | `friendHref`（默认 `/friend`，带 `inv` 透传） |
| 🌿 | 今日穿香 · 按心情挑香 | `/?mode=scent` |
| 🎴 | 今日香签 · 看今日三笺 | `/?mode=daily` |

标题统一「功能名 · 动宾短语」，副文案统一「动作，价值」两段式。路由与首页 `MODES` 一致，两者都已在首页 `?mode=` 白名单里，直达可用。

⚠️ 不要在任何一页手写这三张卡——之前免费页两张、完整版页一张且用 `<a>` 不是 `<Link>`，样式分叉，现在已收口。

---

## 4. 埋点变化

| 事件 | 触发 | props |
|---|---|---|
| `full_report_open` | 免费页点「查看完整版」 | `source: 'result_free'`, `unlocked` |
| `full_report_view` | 完整版页挂载且守卫通过 | `source: 'full_page'` |
| `result_feature_open` | 三张功能入口任一点击 | `feature: friend\|scent\|daily`, `source: result_free\|result_full` |

事件总数 **38 → 41**，`EVENT_LABEL` 与 `scripts/audit-analytics.ts` 的锁同步已改。

**漏斗口径提醒**：`paywall_view` 不再在免费页内联付费墙触发（旧墙代码保留但 `{false && ...}` 禁用）；未付费用户点 CTA 会打开 `PaymentModal`，`unlock_success` 首达去重逻辑不变。看板如果需要看「免费页 → 完整版页」的转化，请用 `full_report_open` / `full_report_view`，不要复用 `paywall_view`。

---

## 5. 文件清单

| 文件 | 改动 |
|---|---|
| `app/result/page.tsx` | `ResultInner` / `ResultSkeleton` 导出，`mode` prop；免费页区块按 mode 包裹；最终分支切换 Teasers / UnlockedContent |
| `app/result/full/page.tsx` | 新增，完整版页 + 付费守卫 |
| `components/FreePageTeasers.tsx` | 新增，缺口感区块 + CTA |
| `components/ResultFeatureLinks.tsx` | 新增，三卡共享组件 |
| `components/UnlockedContent.tsx` | 朋友单卡区块换成共享三卡组件 |
| `lib/analytics/events.ts` | 新增 3 个事件 + label |
| `scripts/audit-analytics.ts` | 事件数锁 38 → 41 |

---

## 6. 验收 / 自测清单

- [ ] `/result?p=暗流`：首屏有人格揭晓 + 六维光谱；本命香清晰、其余两支 blur；底部有三张入口卡 + 缺口感 + CTA
- [ ] 免费页全文搜不到关系解读两段正文、隐藏面/反差香/气味底稿正文
- [ ] `/result/full?p=暗流`：显示 9 个深度 section，无短版重复；三张入口卡齐全
- [ ] 未付费（且非限免期）直接访问 `/result/full` → 跳回 `/result`，无内容闪现
- [ ] 三张卡 href 分别是 `/friend`、`/?mode=scent`、`/?mode=daily`；点进后首页落在对应 tab
- [ ] 限免期内免费页 CTA 为「查看完整版 →」，点击直接进完整版页，不弹支付
- [ ] `npm test`（47 例）、14 个 `scripts/audit-*.ts` 全绿

---

## 7. 已知限制 / 后续

1. **限免期付费墙不出现**：`promoFree` 到 2027-01-15，期间所有用户可看完整版。活动结束后需复查价格文案与支付链路。
2. **`/result/full` 守卫在客户端**：服务端未做二次校验（项目无后端会话）。若未来接入真实支付后端，守卫应移到服务端。
3. **结果页单文件仍 1400+ 行**：本次只做 mode 切分，未做结构性重构。后续动这个大文件请遵循：先 `git show HEAD:app/result/page.tsx > .data/original` 备份，一次性脚本完成替换，只靠编译验证 JSX 结构——逐行字符串补丁极易搞错 fragment 嵌套。
4. **内容配置 L2 运行时接入**（任务 #246）与**生产 DDL 建表**（任务 #245，缺 Supabase 凭据）仍未完成，与本次改动无关但同属待办。
