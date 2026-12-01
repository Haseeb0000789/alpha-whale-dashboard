// app/coin/[symbol]/page.tsx
"use client";

import React, {
  Suspense,
  useState,
  useEffect,
  useMemo,
} from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  useDashboardSocket,
  resolveApiBase,
} from "@/context/DashboardSocketContext";
import {
  CoinDetailData,
  formatCryptoPrice,
  formatPatternName,
  formatSafeRelativeTime,
} from "@/types/types";
import TradingChart from "@/components/TradingChart";
import DepthChart from "@/components/DepthChart";
import { VipAccessGate } from "@/components/AccessGates";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  ArrowLeft,
  Trophy,
  Zap,
  Shield,
  CheckCircle2,
  AlertTriangle,
  History,
  Layers,
  Activity,
  Sparkles,
} from "lucide-react";

function CoinDetailSkeleton() {
  return (
    <div className="min-h-screen text-ink">
      <main className="relative mx-auto max-w-[1600px] space-y-3 px-4 pb-28 pt-4 sm:px-6 md:pb-24">
        <div className="card flex h-[76px] animate-pulse items-center gap-3 px-4">
          <div className="h-10 w-10 rounded-lg bg-panel-3" />
          <div className="space-y-2">
            <div className="h-5 w-40 rounded bg-panel-3" />
            <div className="h-3 w-64 rounded bg-panel-3/60" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="card h-[400px] animate-pulse lg:col-span-7" />
          <div className="card h-[400px] animate-pulse lg:col-span-5" />
        </div>
      </main>
    </div>
  );
}

function CoinDetailContent() {
  const params = useParams();
  const rawSymbol = Array.isArray(params?.symbol)
    ? params.symbol[0]
    : params?.symbol || "DOS";
  const symbol = decodeURIComponent(rawSymbol).trim().toUpperCase();

  // 1. Grab already-loaded WebSocket data in 0ms!
  const {
    signals: wsAlphaSignals,
    spotSignals: wsSpotSignals,
    walls: wsWalls,
    getAuthHeaders,
  } = useDashboardSocket();
  const wsSignals = useMemo(
    () => [...wsAlphaSignals, ...(wsSpotSignals || [])],
    [wsAlphaSignals, wsSpotSignals]
  );

  const [apiCoinData, setApiCoinData] = useState<CoinDetailData | null>(null);
  const [activeTab, setActiveTab] = useState<"signals" | "walls">("signals");
  const [nowMs, setNowMs] = useState<number>(0);

  // 2. Build an INSTANT (0ms) Coin Profile from WebSocket RAM so the user NEVER waits!
  const instantSocketData: CoinDetailData | null = useMemo(() => {
    const coinSignals = wsSignals.filter(
      (s) => s.symbol?.trim().toUpperCase() === symbol
    );
    const coinWalls = wsWalls.filter(
      (w) => w.symbol?.trim().toUpperCase() === symbol
    );

    if (coinSignals.length === 0 && coinWalls.length === 0) {
      return null;
    }

    const latestSig = coinSignals[0];
    const primaryWall = coinWalls[0];

    const realPrice =
      primaryWall?.mid_price ||
      latestSig?.breakout_price ||
      latestSig?.entry_high ||
      primaryWall?.price ||
      0;

    // No invented respect rate: unknown stays null and renders as "—".
    const rawRespect =
      primaryWall?.respect_rate ?? latestSig?.wall_respect_rate ?? null;
    const respectPct =
      rawRespect === null || rawRespect === undefined
        ? null
        : rawRespect <= 1
        ? Math.round(rawRespect * 100)
        : Math.round(rawRespect);

    const finalizedSignals = coinSignals.filter(
      (s) =>
        s.outcome_finalized ||
        (s.outcome_status && s.outcome_status !== "IN_PLAY")
    );
    const computedWinRate =
      finalizedSignals.length > 0
        ? Number(
            (
              (finalizedSignals.filter(
                (s) =>
                  s.hit_tp1 ||
                  s.hit_tp2 ||
                  s.outcome_status === "TP1_HIT" ||
                  s.outcome_status === "TP2_HIT"
              ).length /
                finalizedSignals.length) *
              100
            ).toFixed(1)
          )
        : null; // no finalized outcomes yet → no win rate (was: respect rate)

    const flatWalls = coinWalls.flatMap((w, idx) => {
      if (w.exchange_walls && w.exchange_walls.length > 0) {
        return w.exchange_walls.map((ew, subIdx) => ({
          id: idx * 10 + subIdx + 1,
          exchange: ew.exchange,
          price: Number(ew.price),
          usd_value: Number(ew.usd_value),
          status: "ACTIVE" as const,
          respect_rate: respectPct,
          detected_at: w.last_seen || new Date().toISOString(),
        }));
      }
      return [
        {
          id: idx + 1,
          exchange: w.exchange || "binance_alpha",
          price: Number(w.price),
          usd_value: Number(w.usd_value),
          status: "ACTIVE" as const,
          respect_rate: respectPct,
          detected_at: w.last_seen || new Date().toISOString(),
        },
      ];
    });

    return {
      symbol,
      current_price: Number(realPrice),
      // The socket has no 24h change; extension_pct is distance from the
      // breakout level, not a 24h move, so leave it unknown until the API answers.
      change_24h_pct: null,
      win_rate_pct: computedWinRate,
      total_signals: coinSignals.length,
      active_walls_count: flatWalls.length,
      respect_rate_pct: respectPct,
      bid_ask_ratio: latestSig?.bid_ask_ratio ?? null,
      signals: coinSignals,
      wall_history: flatWalls,
    };
  }, [wsSignals, wsWalls, symbol]);

  // 3. Fetch OHLC candles, L2 depth & full 24h DB history in the background without blocking UI
  useEffect(() => {
    let active = true;
    const initId = setTimeout(() => setNowMs(Date.now()), 0);
    const clockId = setInterval(() => setNowMs(Date.now()), 30000);
    const apiBase = resolveApiBase();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);

    fetch(`${apiBase}/api/coin/${encodeURIComponent(symbol)}`, {
      cache: "no-store",
      signal: controller.signal,
      headers: getAuthHeaders(),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CoinDetailData | null) => {
        clearTimeout(timeoutId);
        if (!active || !data) return;
        setApiCoinData(data);
        setNowMs(Date.now());
      })
      .catch(() => {
        clearTimeout(timeoutId);
      });

    return () => {
      active = false;
      clearTimeout(initId);
      clearInterval(clockId);
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [symbol, getAuthHeaders]);

  // Merge API data (when ready) over Instant WebSocket Data
  const coinData: CoinDetailData | null = useMemo(() => {
    if (apiCoinData && apiCoinData.symbol === symbol) {
      return {
        ...apiCoinData,
        signals:
          apiCoinData.signals?.length > 0
            ? apiCoinData.signals
            : instantSocketData?.signals || [],
        wall_history:
          apiCoinData.wall_history?.length > 0
            ? apiCoinData.wall_history
            : instantSocketData?.wall_history || [],
      };
    }
    return instantSocketData;
  }, [apiCoinData, instantSocketData, symbol]);

  const primarySignal = useMemo(() => {
    if (!coinData || coinData.signals.length === 0) return null;
    return coinData.signals[0];
  }, [coinData]);

  const wallStatusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return "border-emerald-500/25 bg-emerald-500/10 text-emerald-400";
      case "HELD":
        return "border-cyan-500/25 bg-cyan-500/10 text-cyan-300";
      case "PULLED":
        return "border-amber-500/25 bg-amber-500/10 text-amber-300";
      default:
        return "border-rose-500/25 bg-rose-500/10 text-rose-400";
    }
  };

  if (!coinData) {
    return <CoinDetailSkeleton />;
  }

  return (
    <div className="min-h-screen text-ink">
      <main className="relative mx-auto max-w-[1600px] space-y-3 px-4 pb-28 pt-4 sm:px-6 md:pb-24">
        {/* 1. UNIFIED TOP ROW: Token Name & Live Price (Left) + 3 Inline Token History Cards (Right) */}
        <div className="card flex flex-col justify-between gap-3.5 px-4 py-3.5 sm:px-5 xl:flex-row xl:items-center">
          <div className="flex items-center gap-3.5">
            <Link
              href="/signals"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-edge bg-panel-2 text-ink-muted transition-colors hover:border-edge-strong hover:text-ink"
              title="Back to Signals"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl">
                  {symbol}{" "}
                  <span className="text-sm font-normal text-ink-subtle">
                    / USDT
                  </span>
                </h1>

                <span className="font-mono text-lg font-semibold text-ink sm:text-xl">
                  ${formatCryptoPrice(coinData.current_price)}
                </span>

                {coinData.change_24h_pct !== null &&
                  coinData.change_24h_pct !== undefined && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-xs font-medium ${
                        coinData.change_24h_pct >= 0
                          ? "bg-emerald-400/10 text-emerald-400"
                          : "bg-rose-400/10 text-rose-400"
                      }`}
                    >
                      {coinData.change_24h_pct >= 0 ? "+" : ""}
                      {coinData.change_24h_pct.toFixed(2)}% (24H)
                    </span>
                  )}
              </div>
              <p className="mt-1 text-[11px] text-ink-muted">
                {primarySignal
                  ? `Active ${primarySignal.timeframe.toUpperCase()} ${formatPatternName(
                      primarySignal.structure
                    )} • Score ${primarySignal.confidence.toFixed(0)}/100`
                  : "Institutional Token Deep-Dive • Historical 4-Pillar Signals & L2 Whale Wall Audit"}
              </p>
            </div>
          </div>

          {/* Right: 3 Compact Inline Token History Cards */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 xl:w-auto">
            <div className="flex items-center justify-between gap-4 rounded-lg border border-edge/70 bg-canvas/50 px-3.5 py-2.5 transition-colors hover:border-edge-strong">
              <div>
                <span className="block text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                  {symbol} Win Rate
                </span>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-lg font-semibold text-emerald-400">
                    {coinData.win_rate_pct !== null && coinData.win_rate_pct !== undefined
                      ? `${coinData.win_rate_pct.toFixed(1)}%`
                      : "—"}
                  </span>
                  <span className="text-[10px] text-ink-subtle">
                    TP1 (+1.5R)
                  </span>
                </div>
              </div>
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-400">
                <Trophy className="h-4 w-4" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-edge/70 bg-canvas/50 px-3.5 py-2.5 transition-colors hover:border-edge-strong">
              <div>
                <span className="block text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                  Signals Logged
                </span>
                <div className="mt-0.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-lg font-semibold text-white">
                    {coinData.total_signals}
                  </span>
                  <span className="text-[10px] text-ink-subtle">
                    15m • 1h • 4h • 1d
                  </span>
                </div>
              </div>
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-400">
                <Zap className="h-4 w-4" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-edge/70 bg-canvas/50 px-3.5 py-2.5 transition-colors hover:border-edge-strong">
              <div>
                <span className="block text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                  Active Bid Walls
                </span>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="font-mono text-lg font-semibold text-cyan-400">
                    {coinData.active_walls_count}
                  </span>
                  <span className="rounded bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-400">
                    {coinData.respect_rate_pct !== null && coinData.respect_rate_pct !== undefined
                      ? `${coinData.respect_rate_pct}% Held`
                      : "Respect —"}
                  </span>
                </div>
              </div>
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-400/10 text-purple-400">
                <Shield className="h-4 w-4" />
              </div>
            </div>
          </div>
        </div>

        {/* 2. FULL-VIEW CHARTS ROW */}
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <TradingChart
              symbol={symbol}
              timeframe={primarySignal?.timeframe || "1h"}
              // Only real signal levels are drawn. A missing level is 0, which
              // TradingChart skips (no price line) and shows as "—".
              entryPrice={
                primarySignal?.entry_high || primarySignal?.breakout_price || 0
              }
              stopLoss={primarySignal?.stop_loss || 0}
              tp1Price={primarySignal?.tp1_price || 0}
              tp2Price={primarySignal?.tp2_price || 0}
              candles={coinData.ohlc}
              height={330}
            />
          </div>
          <div className="lg:col-span-5">
            <DepthChart
              symbol={symbol}
              midPrice={coinData.current_price}
              wallPrice={coinData.wall_history[0]?.price}
              wallUsd={coinData.wall_history[0]?.usd_value}
              depthData={coinData.depth}
              bidAskRatio={coinData.bid_ask_ratio}
              height={330}
            />
          </div>
        </div>

        {/* 3. TABS: Signal History vs Wall History */}
        <div className="card">
          <div className="-mb-px flex items-center gap-1 overflow-x-auto border-b border-edge px-2 pt-1 no-scrollbar sm:px-3">
            <button
              onClick={() => setActiveTab("signals")}
              className={`relative flex shrink-0 items-center gap-2 px-3 py-3 text-xs font-medium transition-colors ${
                activeTab === "signals"
                  ? "text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Signal History</span>
              <span className="rounded bg-panel-3 px-1.5 font-mono text-[10px] text-ink-muted">{coinData.signals.length}</span>
              {activeTab === "signals" && (
                <motion.div
                  layoutId="coinTabIndicator"
                  transition={{ type: "spring", stiffness: 480, damping: 38 }}
                  className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-emerald-400"
                />
              )}
            </button>

            <button
              onClick={() => setActiveTab("walls")}
              className={`relative flex shrink-0 items-center gap-2 px-3 py-3 text-xs font-medium transition-colors ${
                activeTab === "walls"
                  ? "text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Wall History</span>
              <span className="rounded bg-panel-3 px-1.5 font-mono text-[10px] text-ink-muted">{coinData.wall_history.length}</span>
              {activeTab === "walls" && (
                <motion.div
                  layoutId="coinTabIndicator"
                  transition={{ type: "spring", stiffness: 480, damping: 38 }}
                  className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-emerald-400"
                />
              )}
            </button>
          </div>

          <div className="p-4 sm:p-5">
            <AnimatePresence mode="wait">
              {activeTab === "signals" && coinData.signals.length === 0 ? (
                <motion.div
                  key="signals-empty"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                >
                  <EmptyState
                    bare
                    compact
                    icon={Activity}
                    title="No signals recorded"
                    description={`${symbol} hasn't triggered a 4-Pillar setup in the tracked window yet.`}
                  />
                </motion.div>
              ) : activeTab === "walls" && coinData.wall_history.length === 0 ? (
                <motion.div
                  key="walls-empty"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                >
                  <EmptyState
                    bare
                    compact
                    icon={Layers}
                    title="No wall history"
                    description={`No L2 bid walls have been detected for ${symbol} yet.`}
                  />
                </motion.div>
              ) : activeTab === "signals" ? (
                <motion.div
                  key="signals-tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-x-auto"
                >
                  <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                    <thead className="border-b border-edge text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                      <tr>
                        <th className="py-2.5 pl-3">Time</th>
                        <th className="px-3 py-2.5">Pattern & SMC</th>
                        <th className="px-3 py-2.5">Timeframe</th>
                        <th className="px-3 py-2.5">4-Pillar Score</th>
                        <th className="px-3 py-2.5">Entry</th>
                        <th className="px-3 py-2.5">Stop Loss</th>
                        <th className="px-3 py-2.5">TP1 Target</th>
                        <th className="py-2.5 pr-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-edge/60">
                      {coinData.signals.map((sig, i) => (
                        <tr
                          key={sig.id || i}
                          className="transition-colors hover:bg-panel-2"
                        >
                          <td className="py-3 pl-3 font-mono text-ink-muted">
                            {formatSafeRelativeTime(sig.detected_at, nowMs)}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-ink">
                                {formatPatternName(sig.structure)}
                              </span>
                              {sig.smc_bos && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-violet-400/10 px-1.5 py-0.5 text-[10px] text-violet-300">
                                  <Sparkles className="h-2.5 w-2.5" /> BoS
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <span className="rounded bg-panel-3 px-1.5 py-0.5 font-mono text-[11px] text-ink-muted">
                              {sig.timeframe}
                            </span>
                          </td>
                          <td className="px-3 py-3 font-mono font-medium text-ink">
                            {sig.confidence.toFixed(0)} / 100
                          </td>
                          <td className="px-3 py-3 font-mono text-ink">
                            $
                            {formatCryptoPrice(
                              sig.entry_high || sig.breakout_price
                            )}
                          </td>
                          <td className="px-3 py-3 font-mono text-rose-400">
                            ${formatCryptoPrice(sig.stop_loss)}
                          </td>
                          <td className="px-3 py-3 font-mono font-medium text-emerald-400">
                            ${formatCryptoPrice(sig.tp1_price)}
                          </td>
                          <td className="py-3 pr-3 text-right">
                            {sig.is_extended ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                                <AlertTriangle className="h-3 w-3" /> Extended
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-400/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                                <CheckCircle2 className="h-3 w-3" /> Ready
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </motion.div>
              ) : (
                <motion.div
                  key="walls-tab"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="grid grid-cols-1 gap-3 md:grid-cols-2"
                >
                  {coinData.wall_history.map((w) => (
                    <div
                      key={w.id}
                      className="card card-hover flex flex-col justify-between bg-canvas/40 p-3.5 hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Layers className="h-4 w-4 text-emerald-400" />
                          <span className="font-mono text-base font-semibold text-ink">
                            ${w.usd_value.toLocaleString()}
                          </span>
                          <span className="rounded bg-panel-3 px-1.5 py-0.5 font-mono text-[10px] uppercase text-ink-muted">
                            {w.exchange.replace("_", " ")}
                          </span>
                        </div>

                        <span
                          className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium uppercase ${wallStatusBadge(
                            w.status
                          )}`}
                        >
                          {w.status}
                        </span>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-xs text-ink-muted">
                        <span>
                          Wall Level:{" "}
                          <strong className="font-mono font-medium text-ink">
                            ${formatCryptoPrice(w.price)}
                          </strong>
                        </span>
                        <span>
                          {formatSafeRelativeTime(w.detected_at, nowMs)}
                        </span>
                      </div>

                      <div className="mt-2.5 space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-ink-muted">Respect Rate</span>
                          <span className="font-mono font-medium text-emerald-400">
                            {w.respect_rate !== null && w.respect_rate !== undefined
                              ? `${w.respect_rate}%`
                              : "—"}
                          </span>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-panel-3">
                          <div
                            className="h-full rounded-full bg-emerald-400"
                            style={{
                              width: `${Math.min(100, w.respect_rate ?? 0)}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function CoinDetailPage() {
  return (
    <VipAccessGate>
      <Suspense fallback={<CoinDetailSkeleton />}>
        <CoinDetailContent />
      </Suspense>
    </VipAccessGate>
  );
}
