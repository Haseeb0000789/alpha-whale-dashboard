// lib/signals.ts
// Rules for lists of signals. No React in here, so tests/ can run them with plain Node.
import type { BotSettings, Signal } from "@/types/types";

/**
 * A signal keeps this key in every update, and the next signal gets another one. The id
 * can't tell them apart: a Spot coin has one fixed id for all its signals.
 */
export function signalIdentityKey(sig: Signal): string {
  return `${(sig.symbol || "").trim().toUpperCase()}:${sig.timeframe || ""}:${sig.detected_at || ""}`;
}

/** `cfg` has been through normalizeBotSettings, so its lists are lower-case arrays. */
export function isSignalStrategyEnabled(sig: Signal, cfg: BotSettings): boolean {
  const sym = String(sig.symbol || "").trim().toUpperCase();
  if (cfg.blacklisted_symbols?.includes(sym)) return false;
  const tf = String(sig.timeframe || "").trim().toLowerCase();
  const pat = String(sig.structure || "").trim().toLowerCase();
  const minScoreGate = Number(cfg.min_score ?? 68) || 68;
  return (
    cfg.enabled_timeframes.includes(tf) &&
    cfg.enabled_patterns.includes(pat) &&
    (sig.confidence ?? 0) >= minScoreGate
  );
}

/**
 * The list to show after an update. Spot differs in two ways: an empty update keeps the
 * signals on screen, and a coin has one signal per timeframe, the first one in `incoming`.
 */
export function mergeSignalStream(
  prev: Signal[],
  incoming: Signal[],
  cfg: BotSettings,
  isSpot: boolean
): Signal[] {
  const enabled = incoming.filter((s) => isSignalStrategyEnabled(s, cfg));
  if (
    isSpot &&
    enabled.length === 0 &&
    prev.length > 0 &&
    cfg.enabled_timeframes.length > 0 &&
    cfg.enabled_patterns.length > 0
  ) {
    return prev.filter((s) => isSignalStrategyEnabled(s, cfg));
  }

  const seen = new Set<string>();
  return enabled.filter((s) => {
    const key = isSpot
      ? `${s.symbol.trim().toUpperCase()}:${s.timeframe}`
      : signalIdentityKey(s);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Win rate in %, by the backend's rules: TP1 is a win, breakeven doesn't count, and a stop
 * or a trade that ran out of time is a loss. null while there are no results.
 */
export function winRatePct(signals: Signal[]): number | null {
  let wins = 0;
  let losses = 0;
  for (const s of signals) {
    if (s.hit_tp1 || s.hit_tp2) wins += 1;
    else if (!s.breakeven_exit && (s.hit_sl || s.outcome_finalized)) losses += 1;
  }
  if (wins + losses === 0) return null;
  return Number(((wins / (wins + losses)) * 100).toFixed(1));
}
