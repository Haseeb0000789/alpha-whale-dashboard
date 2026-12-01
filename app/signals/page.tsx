// app/signals/page.tsx
"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { useDashboardSocket } from "@/context/DashboardSocketContext";
import { exportToCSV, SignalCard } from "@/components/SignalTable";
import { VipAccessGate } from "@/components/AccessGates";
import { useToast } from "@/components/ui/Toast";
import { SegmentPill, segmentClass } from "@/components/ui/Segmented";
import { EmptyState, ghostButtonClass } from "@/components/ui/EmptyState";
import {
  Signal,
  TimeframeFilter,
  PATTERN_FILTER_OPTIONS,
  getSyncedNowMs,
  parseUtcTimestampMs,
} from "@/types/types";
import {
  Search,
  Filter,
  SlidersHorizontal,
  Download,
  RefreshCw,
  ArrowUpDown,
  ChevronDown,
  SearchX,
  RotateCcw,
} from "lucide-react";

const TIMEFRAMES: TimeframeFilter[] = ["ALL", "15m", "1h", "4h", "1d"];

type MarketTab = "ALPHA" | "SPOT";
type SpotStyleFilter = "ALL" | "SCALP" | "SWING";
type SortMode = "relevance" | "confidence" | "time";
type OutcomeFilter = "ALL" | "IN_PLAY" | "TP_HIT" | "BREAKEVEN" | "SL_HIT";

/**
 * Relevance score used to rank the signals grid. Pulled out of the sort
 * comparator (where it was an inline block of magic numbers) so it has a
 * name, a single place to tune, and can be unit tested on its own.
 *
 * Weights: base confidence score, a freshness bonus that decays over the
 * first ~10h, a bonus for non-extended ("Ready") setups, a bonus when the
 * L2 wall pillar contributed, relative-strength-vs-BTC bonus, and a bonus
 * for signals still in play (not yet finalized). The result is bucketed to
 * the nearest even number, matching the previous inline rounding.
 */
function calculateSignalRelevance(signal: Signal, refNowMs: number): number {
  const detectedMs = parseUtcTimestampMs(signal.detected_at) || 0;
  const ageHours = Math.max(0, (refNowMs - detectedMs) / 3600000);

  const freshnessBonus = Math.max(0, 45 - ageHours * 4.5);
  const readyBonus = signal.is_extended ? 0 : 25;
  const wallBonus = (signal.p2_wall_score ?? 0) > 0 ? 15 : 0;
  const relativeStrengthBonus = Math.max(0, (signal.rs_vs_btc ?? 0) * 2.5);
  const inPlayBonus = (signal.outcome_status || "IN_PLAY") === "IN_PLAY" ? 20 : 0;

  const rawTotal =
    signal.confidence +
    freshnessBonus +
    readyBonus +
    wallBonus +
    relativeStrengthBonus +
    inPlayBonus;

  return Math.round(rawTotal / 2) * 2;
}

function SignalsGridContent() {
  const router = useRouter();
  const {
    signals,
    spotSignals: wsSpotSignals,
    settings,
    isInitialLoading,
    triggerRefresh,
  } = useDashboardSocket();
  const { toast } = useToast();
  const [nowMs, setNowMs] = useState<number>(0);

  const [marketTab, setMarketTab] = useState<MarketTab>("ALPHA");
  const [spotStyleFilter, setSpotStyleFilter] = useState<SpotStyleFilter>("ALL");

  const [selectedTf, setSelectedTf] = useState<TimeframeFilter>("ALL");
  const [selectedPattern, setSelectedPattern] = useState<string>("ALL");
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>("ALL");
  const syncedMinScore = settings?.min_score ?? 68;
  const [customScoreState, setCustomScoreState] = useState<{
    base: number;
    val: number;
  } | null>(null);
  const minScore =
    customScoreState && customScoreState.base === syncedMinScore
      ? customScoreState.val
      : syncedMinScore;
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [onlyReady, setOnlyReady] = useState<boolean>(false);
  const [sortMode, setSortMode] = useState<SortMode>("relevance");

  const activeSpotPool = useMemo(() => wsSpotSignals ?? [], [wsSpotSignals]);
  const rawDataset = marketTab === "ALPHA" ? signals : activeSpotPool;

  // Enforce Control Panel Active Strategy Filters case-insensitively in 0ms
  const baseDataset = useMemo(() => {
    const rawTfs = settings?.enabled_timeframes;
    const rawPats = settings?.enabled_patterns;
    const enabledTfs = Array.isArray(rawTfs)
      ? new Set(rawTfs.map((t) => String(t).trim().toLowerCase()))
      : null;
    const enabledPats = Array.isArray(rawPats)
      ? new Set(rawPats.map((p) => String(p).trim().toLowerCase()))
      : null;
    return rawDataset.filter((s) => {
      const tf = String(s.timeframe || "").trim().toLowerCase();
      const pat = String(s.structure || "").trim().toLowerCase();
      if (enabledTfs && !enabledTfs.has(tf)) {
        return false;
      }
      if (enabledPats && !enabledPats.has(pat)) {
        return false;
      }
      return true;
    });
  }, [rawDataset, settings]);

  useEffect(() => {
    const initId = setTimeout(() => setNowMs(getSyncedNowMs()), 0);
    const id = setInterval(() => setNowMs(getSyncedNowMs()), 30000);
    return () => {
      clearTimeout(initId);
      clearInterval(id);
    };
  }, [rawDataset.length]);

  const outcomeCounts = useMemo(() => {
    let inPlay = 0;
    let tpHit = 0;
    let tp2Hit = 0;
    let breakeven = 0;
    let slHit = 0;
    let scalpCount = 0;
    let swingCount = 0;

    for (const s of baseDataset) {
      const st = s.outcome_status || "IN_PLAY";
      if (st === "TP2_HIT") {
        tpHit++;
        tp2Hit++;
      } else if (st === "TP1_HIT") {
        tpHit++;
      } else if (st === "BREAKEVEN") {
        breakeven++;
      } else if (st === "SL_HIT") {
        slHit++;
      } else {
        inPlay++;
      }

      if (s.trade_style === "SWING" || s.timeframe === "4h" || s.timeframe === "1d") {
        swingCount++;
      } else {
        scalpCount++;
      }
    }

    return {
      total: baseDataset.length,
      inPlay,
      tpHit,
      tp2Hit,
      breakeven,
      slHit,
      scalpCount,
      swingCount,
    };
  }, [baseDataset]);

  const filteredSignals = useMemo(() => {
    if (baseDataset.length === 0) return [];

    const list = baseDataset.filter((sig) => {
      const cleanSym = sig.symbol.trim().toUpperCase();
      if (onlyReady && sig.is_extended) return false;

      if (marketTab === "SPOT" && spotStyleFilter !== "ALL") {
        const style =
          sig.trade_style ||
          (sig.timeframe === "4h" || sig.timeframe === "1d" ? "SWING" : "SCALP");
        if (style !== spotStyleFilter) return false;
      }

      const st = sig.outcome_status || "IN_PLAY";
      if (outcomeFilter === "IN_PLAY" && st !== "IN_PLAY") return false;
      if (
        outcomeFilter === "TP_HIT" &&
        st !== "TP1_HIT" &&
        st !== "TP2_HIT"
      ) {
        return false;
      }
      if (outcomeFilter === "BREAKEVEN" && st !== "BREAKEVEN") return false;
      if (outcomeFilter === "SL_HIT" && st !== "SL_HIT") return false;

      const matchesTf =
        selectedTf === "ALL" ||
        sig.timeframe.toLowerCase() === selectedTf.toLowerCase();
      const matchesPattern =
        selectedPattern === "ALL" ||
        sig.structure.toLowerCase() === selectedPattern.toLowerCase();
      const matchesScore = sig.confidence >= minScore;
      const matchesSearch =
        !searchQuery.trim() ||
        cleanSym.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
        sig.structure.toLowerCase().includes(searchQuery.trim().toLowerCase());

      return matchesTf && matchesPattern && matchesScore && matchesSearch;
    });

    return [...list].sort((a, b) => {
      const symA = a.symbol.trim().toUpperCase();
      const symB = b.symbol.trim().toUpperCase();
      const timeA = parseUtcTimestampMs(a.detected_at) || 0;
      const timeB = parseUtcTimestampMs(b.detected_at) || 0;

      if (sortMode === "relevance") {
        const refNow = Math.max(nowMs, getSyncedNowMs(), timeA, timeB);
        const totalA = calculateSignalRelevance(a, refNow);
        const totalB = calculateSignalRelevance(b, refNow);

        if (totalB !== totalA) return totalB - totalA;
        if (b.confidence !== a.confidence) return b.confidence - a.confidence;
        return symA.localeCompare(symB);
      }

      if (sortMode === "confidence") {
        if (b.confidence !== a.confidence) return b.confidence - a.confidence;
        if (timeB !== timeA) return timeB - timeA;
        return symA.localeCompare(symB);
      }

      const bucketA = Math.floor(timeA / 120000);
      const bucketB = Math.floor(timeB / 120000);
      if (bucketB !== bucketA) return bucketB - bucketA;
      if (b.confidence !== a.confidence) return b.confidence - a.confidence;
      return symA.localeCompare(symB);
    });
  }, [
    baseDataset,
    marketTab,
    spotStyleFilter,
    nowMs,
    selectedTf,
    selectedPattern,
    outcomeFilter,
    minScore,
    searchQuery,
    onlyReady,
    sortMode,
  ]);

  const resetAllFilters = () => {
    setSelectedTf("ALL");
    setSelectedPattern("ALL");
    setOutcomeFilter("ALL");
    setSpotStyleFilter("ALL");
    setOnlyReady(false);
    setSearchQuery("");
    setCustomScoreState(null);
  };

  const handleExportCsv = () => {
    exportToCSV(filteredSignals);
    toast(`Exported ${filteredSignals.length} signals to CSV.`, {
      variant: "success",
      title: "Export complete",
    });
  };

  const outcomeTone: Record<OutcomeFilter, string> = {
    ALL: "text-ink",
    IN_PLAY: "text-cyan-300",
    TP_HIT: "text-emerald-400",
    BREAKEVEN: "text-amber-300",
    SL_HIT: "text-rose-400",
  };

  return (
    <main className="mx-auto max-w-[1600px] space-y-4 px-4 pb-28 pt-4 sm:px-6 md:pb-24">
      {/* 1. TOP BAR: Market Segmented Control + Outcome Pills */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-4 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
          <div className="flex w-max items-center gap-2">
            {/* Segmented Control */}
            <div className="inline-flex items-center rounded-lg border border-edge bg-panel p-0.5">
              <button
                onClick={() => {
                  setMarketTab("ALPHA");
                  setOutcomeFilter("ALL");
                  setSpotStyleFilter("ALL");
                  if (
                    selectedPattern !== "ALL" &&
                    !signals.some(
                      (s) =>
                        String(s.structure || "").toLowerCase() ===
                        selectedPattern.toLowerCase()
                    )
                  ) {
                    setSelectedPattern("ALL");
                  }
                }}
                className={segmentClass(marketTab === "ALPHA", "md")}
                aria-pressed={marketTab === "ALPHA"}
              >
                {marketTab === "ALPHA" && <SegmentPill id="signals-market" />}
                <span className="relative">Alpha Breakouts</span>
                <span className="relative rounded bg-canvas/60 px-1.5 font-mono text-[10px] text-ink-muted">
                  {signals.length}
                </span>
              </button>

              <button
                onClick={() => {
                  setMarketTab("SPOT");
                  setOutcomeFilter("ALL");
                  setSpotStyleFilter("ALL");
                  if (selectedTf === "1d") {
                    setSelectedTf("ALL");
                  }
                  if (
                    selectedPattern !== "ALL" &&
                    !activeSpotPool.some(
                      (s) =>
                        String(s.structure || "").toLowerCase() ===
                        selectedPattern.toLowerCase()
                    )
                  ) {
                    setSelectedPattern("ALL");
                  }
                  if (activeSpotPool.length === 0) {
                    triggerRefresh();
                  }
                }}
                className={segmentClass(marketTab === "SPOT", "md")}
                aria-pressed={marketTab === "SPOT"}
              >
                {marketTab === "SPOT" && <SegmentPill id="signals-market" />}
                <span className="relative">CEX Spot</span>
                <span className="relative rounded bg-canvas/60 px-1.5 font-mono text-[10px] text-ink-muted">
                  {activeSpotPool.length}
                </span>
              </button>
            </div>

            {/* Sub-segmented control when Spot tab is active */}
            <AnimatePresence initial={false}>
              {marketTab === "SPOT" && (
                <motion.div
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -6 }}
                  transition={{ duration: 0.16 }}
                  className="inline-flex items-center rounded-lg border border-edge bg-panel p-0.5"
                >
                  <button
                    onClick={() => setSpotStyleFilter("ALL")}
                    className={segmentClass(spotStyleFilter === "ALL")}
                    aria-pressed={spotStyleFilter === "ALL"}
                  >
                    {spotStyleFilter === "ALL" && <SegmentPill id="signals-spot-style" />}
                    <span className="relative">All</span>
                    <span className="relative font-mono text-ink-subtle">{outcomeCounts.total}</span>
                  </button>
                  <button
                    onClick={() => setSpotStyleFilter("SCALP")}
                    className={segmentClass(spotStyleFilter === "SCALP")}
                    aria-pressed={spotStyleFilter === "SCALP"}
                  >
                    {spotStyleFilter === "SCALP" && <SegmentPill id="signals-spot-style" />}
                    <span className="relative">Scalp</span>
                    <span className="relative font-mono text-ink-subtle">{outcomeCounts.scalpCount}</span>
                  </button>
                  <button
                    onClick={() => setSpotStyleFilter("SWING")}
                    className={segmentClass(spotStyleFilter === "SWING")}
                    aria-pressed={spotStyleFilter === "SWING"}
                  >
                    {spotStyleFilter === "SWING" && <SegmentPill id="signals-spot-style" />}
                    <span className="relative">Swing</span>
                    <span className="relative font-mono text-ink-subtle">{outcomeCounts.swingCount}</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Outcome Filter Strip — horizontally scrollable on mobile */}
        <div className="-mx-4 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
          <div className="flex w-max items-center gap-1">
            {(
              [
                ["ALL", "All", outcomeCounts.total],
                ["IN_PLAY", "In-Play", outcomeCounts.inPlay],
                ["TP_HIT", "TP Hit", outcomeCounts.tpHit],
                ["BREAKEVEN", "Breakeven", outcomeCounts.breakeven],
                ["SL_HIT", "SL Hit", outcomeCounts.slHit],
              ] as [OutcomeFilter, string, number][]
            ).map(([val, label, count]) => {
              const active = outcomeFilter === val;
              return (
                <button
                  key={val}
                  onClick={() => setOutcomeFilter(val)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                    active
                      ? "border-edge-strong bg-panel-2 text-ink"
                      : "border-transparent text-ink-muted hover:bg-panel hover:text-ink"
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`font-mono font-semibold ${
                      active ? outcomeTone[val] : "text-ink-subtle"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. FILTER & SORT TOOLBAR */}
      <div className="card flex flex-col gap-2 p-2 text-xs lg:flex-row lg:items-center lg:justify-between">
        {/* Row A: search + timeframe + pattern */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search symbol or pattern…"
              className="w-full rounded-lg border border-edge bg-canvas py-1.5 pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-subtle transition focus:border-edge-strong focus:outline-none sm:w-52"
            />
          </div>

          <div className="-mx-2 overflow-x-auto px-2 no-scrollbar sm:mx-0 sm:px-0">
            <div className="flex w-max items-center gap-2">
              <div className="inline-flex items-center gap-0.5 rounded-lg border border-edge bg-canvas p-0.5">
                <Filter className="ml-1.5 mr-0.5 h-3 w-3 shrink-0 text-ink-subtle" />
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    onClick={() => setSelectedTf(tf)}
                    className={segmentClass(selectedTf === tf)}
                    aria-pressed={selectedTf === tf}
                  >
                    {selectedTf === tf && <SegmentPill id="signals-timeframe" />}
                    <span className="relative">{tf}</span>
                  </button>
                ))}
              </div>

              <div className="relative flex items-center">
                <SlidersHorizontal className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-subtle" />
                <select
                  value={selectedPattern}
                  onChange={(e) => setSelectedPattern(e.target.value)}
                  className="appearance-none rounded-lg border border-edge bg-canvas py-1.5 pl-8 pr-7 text-xs text-ink transition hover:border-edge-strong focus:border-edge-strong focus:outline-none"
                >
                  {PATTERN_FILTER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-ink-subtle" />
              </div>
            </div>
          </div>
        </div>

        {/* Row B: sort + ready + min score + export */}
        <div className="-mx-2 overflow-x-auto px-2 no-scrollbar sm:mx-0 sm:px-0">
          <div className="flex w-max items-center gap-2">
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-edge bg-canvas p-0.5">
              <ArrowUpDown className="ml-1.5 mr-0.5 h-3 w-3 shrink-0 text-ink-subtle" />
              {(
                [
                  ["relevance", "Relevant"],
                  ["confidence", "Score"],
                  ["time", "Newest"],
                ] as [SortMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  onClick={() => setSortMode(mode)}
                  className={segmentClass(sortMode === mode)}
                  aria-pressed={sortMode === mode}
                >
                  {sortMode === mode && <SegmentPill id="signals-sort" />}
                  <span className="relative">{label}</span>
                </button>
              ))}
            </div>

            <button
              onClick={() => setOnlyReady(!onlyReady)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                onlyReady
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  : "border-edge bg-canvas text-ink-muted hover:border-edge-strong hover:text-ink"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  onlyReady ? "bg-emerald-400" : "bg-ink-subtle"
                }`}
              />
              Ready only
            </button>

            <div className="flex shrink-0 items-center gap-2 rounded-lg border border-edge bg-canvas px-2.5 py-1">
              <span className="text-[11px] text-ink-muted">Min</span>
              <input
                type="range"
                min={0}
                max={100}
                value={minScore}
                aria-label="Minimum signal score"
                onChange={(e) =>
                  setCustomScoreState({
                    base: syncedMinScore,
                    val: Number(e.target.value),
                  })
                }
                style={{ "--range-pct": `${minScore}%` } as React.CSSProperties}
                className="range-slider w-20"
              />
              <span className="w-7 text-right font-mono text-[11px] font-semibold text-ink">
                {minScore}+
              </span>
            </div>

            <button
              onClick={handleExportCsv}
              disabled={filteredSignals.length === 0}
              title="Export CSV"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-edge bg-canvas px-2.5 py-1.5 text-[11px] font-medium text-ink-muted transition hover:border-edge-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Result count */}
      {!isInitialLoading && baseDataset.length > 0 && (
        <p className="px-0.5 text-[11px] text-ink-subtle">
          Showing <span className="font-mono text-ink-muted">{filteredSignals.length}</span>{" "}
          of <span className="font-mono text-ink-muted">{baseDataset.length}</span> setups
        </p>
      )}

      {/* 3. SIGNAL CARDS GRID */}
      <div className="min-h-[480px]">
        {isInitialLoading && baseDataset.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="card h-[212px] animate-pulse p-4"
                style={{ animationDelay: `${n * 70}ms` }}
              >
                <div className="flex items-start justify-between">
                  <div className="space-y-2">
                    <div className="h-4 w-28 rounded bg-panel-3" />
                    <div className="h-3 w-20 rounded bg-panel-3/60" />
                  </div>
                  <div className="h-9 w-9 rounded-full bg-panel-3" />
                </div>
                <div className="my-3 h-14 rounded-lg bg-panel-3/30" />
                <div className="grid grid-cols-3 gap-1.5">
                  <div className="h-10 rounded-lg bg-panel-3/40" />
                  <div className="h-10 rounded-lg bg-panel-3/40" />
                  <div className="h-10 rounded-lg bg-panel-3/40" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredSignals.length === 0 ? (
          <EmptyState
            icon={SearchX}
            live={baseDataset.length === 0}
            title={
              baseDataset.length === 0
                ? "Scanning for setups…"
                : "No signals found for this filter"
            }
            description={
              baseDataset.length === 0
                ? `Watching ${marketTab === "SPOT" ? "main CEX spot" : "Binance Alpha"} markets for setups scoring ${minScore}+ on your enabled strategies. New setups appear here the moment they trigger.`
                : `0 of ${baseDataset.length} active setups match your current filters.`
            }
            action={
              <>
                {baseDataset.length > 0 && (
                  <button onClick={resetAllFilters} className={ghostButtonClass}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset filters</span>
                  </button>
                )}
                <button onClick={triggerRefresh} className={ghostButtonClass}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Refresh</span>
                </button>
              </>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence initial={false}>
              {filteredSignals.map((sig, idx) => {
                const cleanSym = (sig.symbol || "").trim().toUpperCase();
                const stableKey =
                  marketTab === "SPOT"
                    ? `SPOT-${cleanSym}-${sig.timeframe}`
                    : sig.id
                    ? `ALPHA-${sig.id}`
                    : `ALPHA-${cleanSym}-${sig.timeframe}-${sig.detected_at || idx}`;

                return (
                  <SignalCard
                    key={stableKey}
                    sig={sig}
                    nowMs={nowMs}
                    isSpotCard={marketTab === "SPOT" || sig.market_type === "SPOT"}
                    onClick={() =>
                      router.push(`/coin/${encodeURIComponent(cleanSym)}`)
                    }
                  />
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </main>
  );
}

export default function SignalsGridPage() {
  return (
    <VipAccessGate>
      <SignalsGridContent />
    </VipAccessGate>
  );
}
