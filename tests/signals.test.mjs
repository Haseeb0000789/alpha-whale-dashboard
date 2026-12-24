// Run with: npm test (Node 22.18 or newer, which runs TypeScript as it is)
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  isSignalStrategyEnabled,
  mergeSignalStream,
  signalIdentityKey,
  winRatePct,
} from "../lib/signals.ts";

const settings = {
  min_score: 68,
  enabled_timeframes: ["1h", "4h"],
  enabled_patterns: ["double_bottom", "vwap_ema_pullback"],
  blacklisted_symbols: ["PEPE"],
};

// Two Spot signals on one coin, a day apart. The backend gives them the same id.
const first = {
  id: 90001,
  symbol: "SOL",
  timeframe: "4h",
  structure: "double_bottom",
  confidence: 80,
  detected_at: "2026-12-22T08:00:00+00:00",
  entry_high: 100,
  outcome_status: "TP1_HIT",
  hit_tp1: true,
  realized_pnl_pct: 1.8,
};
const second = {
  id: 90001,
  symbol: "SOL",
  timeframe: "4h",
  structure: "vwap_ema_pullback",
  confidence: 90,
  detected_at: "2026-12-23T08:00:10+00:00",
  entry_high: 118,
  outcome_status: "IN_PLAY",
  hit_tp1: false,
};

describe("a second Spot signal on the same coin and timeframe", () => {
  test("counts as new, so the alarm rings", () => {
    const known = new Set([signalIdentityKey(first)]);
    assert.equal(known.has(signalIdentityKey(second)), false);
  });

  test("shows its own time and nothing of the last signal", () => {
    assert.deepEqual(mergeSignalStream([first], [second], settings, true), [second]);
  });

  test("replaces the last signal at once when it is announced on its own", () => {
    assert.deepEqual(mergeSignalStream([first], [second, first], settings, true), [second]);
  });
});

describe("the same signal in a later update", () => {
  const update = { ...first, confidence: 82, outcome_status: "TP2_HIT", hit_tp2: true };

  test("is not new", () => {
    assert.equal(signalIdentityKey(update), signalIdentityKey(first));
  });

  test("shows its latest state", () => {
    assert.deepEqual(mergeSignalStream([first], [update], settings, true), [update]);
  });
});

test("an empty update keeps Spot signals on screen but clears Alpha signals", () => {
  assert.deepEqual(mergeSignalStream([first], [], settings, true), [first]);
  assert.deepEqual(mergeSignalStream([first], [], settings, false), []);
});

test("an empty update still drops Spot signals that were turned off", () => {
  const only1h = { ...settings, enabled_timeframes: ["1h"] };
  assert.deepEqual(mergeSignalStream([first], [], only1h, true), []);
});

test("Alpha keeps every signal of a coin, each of them once", () => {
  const old = { ...first, id: 11 };
  const latest = { ...second, id: 12 };
  assert.deepEqual(mergeSignalStream([], [latest, old, latest], settings, false), [latest, old]);
});

test("only signals that the settings allow are shown", () => {
  assert.equal(isSignalStrategyEnabled(first, settings), true);
  for (const change of [
    { symbol: "pepe" },
    { timeframe: "15m" },
    { structure: "cup_and_handle" },
    { confidence: 67.9 },
  ]) {
    assert.equal(isSignalStrategyEnabled({ ...first, ...change }, settings), false, JSON.stringify(change));
  }
});

describe("win rate", () => {
  const win = { hit_tp1: true };
  const stopped = { hit_sl: true, outcome_finalized: true };
  const breakeven = { breakeven_exit: true, outcome_finalized: true };
  const expired = { outcome_finalized: true };
  const running = { outcome_finalized: false };

  test("is unknown without results", () => {
    assert.equal(winRatePct([]), null);
    assert.equal(winRatePct([running, breakeven]), null);
  });

  test("counts stops and expired trades as losses, and leaves out breakeven", () => {
    assert.equal(winRatePct([win, stopped, expired, breakeven, running]), 33.3);
  });

  test("counts TP1 as a win while the trade is still running", () => {
    assert.equal(winRatePct([{ ...running, ...win }]), 100);
  });

  test("is 0 when every result is a loss", () => {
    assert.equal(winRatePct([stopped]), 0);
  });
});
