/**
 * AnswerSignal 的单测：守「确定性 / 纯读 / 兜底链 / 零 PII」。
 * 用假的 localStorage（不依赖浏览器），因此 SSR 与客户端两条路径都能测。
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { signalKey, signalHash, signalRand, buildAnswerSignal, type AnswerSignal } from "../lib/resultSignal";
import { RADAR_DIMS } from "../lib/personalities";

const base: AnswerSignal = {
  personalityName: "霜冷",
  radar: Object.fromEntries(RADAR_DIMS.map((d) => [d, 0.5])) as AnswerSignal["radar"],
  pathLabels: ["余温", "旷野"],
  calChoices: ["cal1b", "cal2a", "cal3c"],
  seed: "vid-123",
};

test("signalKey 字段顺序固定、同信号完全确定", () => {
  assert.equal(signalKey(base), signalKey({ ...base }));
  assert.equal(signalKey(base).split("|").length, 5);
});

test("任何字段变化都会改变 key（人格 / 雷达 / 路径 / 校准 / 种子）", () => {
  const variants: AnswerSignal[] = [
    { ...base, personalityName: "荒岛" },
    { ...base, radar: { ...base.radar, 柑橘: 0.9 } },
    { ...base, pathLabels: [...base.pathLabels, "霜线"] },
    { ...base, calChoices: [...base.calChoices, "cal4a"] },
    { ...base, seed: "vid-456" },
  ];
  const keys = new Set([signalKey(base), ...variants.map(signalKey)]);
  assert.equal(keys.size, variants.length + 1);
});

test("哈希与 signalRand 稳定且落在 [0,1)", () => {
  assert.equal(signalHash("abc"), signalHash("abc"));
  assert.notEqual(signalHash("abc"), signalHash("abd"));
  for (const purpose of ["parseQuote", "philosophy", "alone"]) {
    const r = signalRand(base, purpose);
    assert.ok(r >= 0 && r < 1);
    assert.equal(r, signalRand({ ...base }, purpose));
  }
  assert.notEqual(signalRand(base, "a"), signalRand(base, "b"));
});

test("SSR / 无人格名 → null（走兜底静态表）", () => {
  assert.equal(buildAnswerSignal(), null);
  // 本文件在 Node 下运行，window 未定义
  assert.equal(buildAnswerSignal("霜冷"), null);
});

test("客户端：只读取既有键，缺信号时返回 null", () => {
  const store = new Map<string, string>();
  const g = globalThis as unknown as { window?: unknown; localStorage?: unknown };
  const oldWindow = g.window;
  const oldLS = g.localStorage;
  g.window = {};
  g.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  };
  try {
    assert.equal(buildAnswerSignal("霜冷"), null);

    store.set("crushxiangjian_radar_scores", JSON.stringify({ citrus: 90, woody: 20 }));
    store.set("crushxiangjian_path_labels", JSON.stringify([{ label: "余温", emoji: "🔥" }]));
    store.set("crushxiangjian_calibration_choices", JSON.stringify(["cal1b", "cal2a"]));
    store.set("crushxiangjian_personality_id", "荒岛");
    store.set("cx_vid", "vid-abc");

    const s = buildAnswerSignal("霜冷");
    assert.ok(s);
    assert.equal(s.personalityName, "荒岛");
    assert.equal(s.pathLabels[0], "余温");
    assert.deepEqual(s.calChoices, ["cal1b", "cal2a"]);
    assert.equal(s.seed, "vid-abc");
    assert.equal(s.radar.柑橘, 0.9);
    assert.equal(s.radar.木质, 0.2);
    assert.equal(s.radar.花香, 0);
    assert.equal(signalKey(s), signalKey(buildAnswerSignal("霜冷")!));

    // 坏 JSON 不应抛出，也不应产生伪信号
    store.clear();
    store.set("crushxiangjian_calibration_choices", "{bad json");
    store.set("crushxiangjian_path_labels", "[bad");
    assert.equal(buildAnswerSignal("霜冷"), null);
  } finally {
    g.window = oldWindow;
    g.localStorage = oldLS;
  }
});

test("信号内容不含 PII 维度（无 UA / 手机 / 邮箱 / 答案原文）", () => {
  const k = signalKey(base);
  for (const w of ["@163.com", "iPhone", "userAgent", "phone"]) assert.ok(!k.includes(w));
  assert.ok(!("rawAnswers" in base));
  assert.ok(!("traits" in base));
});
