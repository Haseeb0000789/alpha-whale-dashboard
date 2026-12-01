// app/walls/page.tsx
"use client";

import React, { useState, useMemo, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import WallTable from "@/components/WallTable";
import DepthChart from "@/components/DepthChart";
import { VipAccessGate } from "@/components/AccessGates";
import {
  useDashboardSocket,
  resolveApiBase,
} from "@/context/DashboardSocketContext";
import { DepthPoint, parseUtcTimestampMs } from "@/types/types";
import {
  RefreshCw,
  Search,
  BarChart3,
  ChevronDown,
  ChevronUp,
  X,
} from "lucide-react";

function isBinanceExchange(exchange?: string | null): boolean {
  const ex = (exchange || "").trim().toLowerCase();
  return ex.includes("binance");
}

function LiveWallsContent() {
  const {
    walls,
    settings,
    isInitialLoading,
    triggerRefresh,
    getAuthHeaders,
  } = useDashboardSocket();
  const [searchSymbol, setSearchSymbol] = useState<string>("");
  const exchangeFilter = "BINANCE";

  const syncedMinScore = settings?.min_score ?? 68;
  const syncedMinWallUsd = settings?.min_wall_usd ?? 5000;
  const maxProximityPct =
    settings?.max_wall_distance_pct ?? settings?.proximity_pct ?? 1.5;

  const [scoreOverride, setScoreOverride] = useState<{
    base: number;
    val: number;
  } | null>(null);
  const [sizeOverride, setSizeOverride] = useState<{
    base: number;
    val: number;
  } | null>(null);

  const effectiveMinScore =
    scoreOverride && scoreOverride.base === syncedMinScore
      ? scoreOverride.val
      : syncedMinScore;
  const minWallUsd =
    sizeOverride && sizeOverride.base === syncedMinWallUsd
      ? sizeOverride.val
      : syncedMinWallUsd;

  const [selectedWallSymbol, setSelectedWallSymbol] = useState<string>("");
  const [showDepthDrawer, setShowDepthDrawer] = useState<boolean>(false);
  const [fetchedDepthState, setFetchedDepthState] = useState<{
    symbol: string;
    depth?: DepthPoint[];
    bidAskRatio?: number | null;
  } | null>(null);

  const filteredWalls = useMemo(() => {
    return walls
      .map((w) => {
        const wallScore = Number(
          w.score ?? w.wall_score ?? w.entry_score ?? w.relevance_score ?? 0
        );
        if (wallScore < effectiveMinScore) {
          return null;
        }

        // Mid price must come from real data: the reported mid, or one derived
        // from a reported distance. Without either, the proximity filter can't
        // be verified, so the wall is skipped instead of assuming a distance.
        const canonicalMid =
          w.mid_price && w.mid_price > w.price
            ? w.mid_price
            : typeof w.distance_pct === "number" && w.distance_pct > 0
            ? w.price * (1 + w.distance_pct / 100)
            : null;
        if (canonicalMid === null) return null;

        if (w.exchange_walls && w.exchange_walls.length > 0) {
          const validExWalls = w.exchange_walls
            .filter((ew) =>
              exchangeFilter === "BINANCE"
                ? isBinanceExchange(ew.exchange)
                : true
            )
            .map((ew) => {
              const trueDist =
                canonicalMid > ew.price
                  ? Number(
                      (((canonicalMid - ew.price) / canonicalMid) * 100).toFixed(2)
                    )
                  : -1;
              return {
                ...ew,
                distance_pct: trueDist,
              };
            })
            .filter(
              (ew) =>
                ew.usd_value >= minWallUsd &&
                ew.price < canonicalMid &&
                ew.distance_pct >= 0.01 &&
                ew.distance_pct <= maxProximityPct
            );

          if (validExWalls.length === 0) return null;
          validExWalls.sort((a, b) => a.distance_pct - b.distance_pct);

          const newTotal = validExWalls.reduce(
            (sum, ew) => sum + ew.usd_value,
            0
          );
          if (newTotal < minWallUsd) return null;

          return {
            ...w,
            score: wallScore,
            wall_score: wallScore,
            entry_score: wallScore,
            mid_price: canonicalMid,
            price: validExWalls[0].price,
            exchange: validExWalls[0].exchange,
            distance_pct: validExWalls[0].distance_pct,
            usd_value: newTotal,
            exchange_walls: validExWalls,
          };
        }

        if (exchangeFilter === "BINANCE" && !isBinanceExchange(w.exchange)) {
          return null;
        }

        const singleDist =
          canonicalMid > w.price
            ? Number((((canonicalMid - w.price) / canonicalMid) * 100).toFixed(2))
            : -1;

        if (
          w.usd_value < minWallUsd ||
          singleDist < 0.01 ||
          singleDist > maxProximityPct
        ) {
          return null;
        }

        return {
          ...w,
          score: wallScore,
          wall_score: wallScore,
          entry_score: wallScore,
          mid_price: canonicalMid,
          distance_pct: singleDist,
        };
      })
      .filter((w): w is NonNullable<typeof w> => {
        if (!w) return false;
        const sym = w.symbol.trim().toUpperCase();
        if (
          searchSymbol.trim() &&
          !sym.toLowerCase().includes(searchSymbol.trim().toLowerCase())
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const tsA = parseUtcTimestampMs(
          a.first_detected_at || a.detected_at || a.last_seen || a.last_seen_at
        );
        const tsB = parseUtcTimestampMs(
          b.first_detected_at || b.detected_at || b.last_seen || b.last_seen_at
        );
        const safeA = isNaN(tsA) ? 0 : tsA;
        const safeB = isNaN(tsB) ? 0 : tsB;
        if (safeB !== safeA) return safeB - safeA;
        return b.usd_value - a.usd_value;
      });
  }, [
    walls,
    minWallUsd,
    effectiveMinScore,
    exchangeFilter,
    maxProximityPct,
    searchSymbol,
  ]);

  const focusedWall = useMemo(() => {
    if (selectedWallSymbol) {
      const found = filteredWalls.find(
        (w) => w.symbol.trim().toUpperCase() === selectedWallSymbol
      );
      if (found) return found;
    }
    return filteredWalls[0] ?? null;
  }, [filteredWalls, selectedWallSymbol]);

  const focusedSym = focusedWall?.symbol?.trim().toUpperCase() || "";
  const liveDepth =
    fetchedDepthState && fetchedDepthState.symbol === focusedSym
      ? fetchedDepthState.depth
      : undefined;
  const liveBidAskRatio =
    fetchedDepthState && fetchedDepthState.symbol === focusedSym
      ? fetchedDepthState.bidAskRatio
      : undefined;

  useEffect(() => {
    if (!focusedSym || !showDepthDrawer) return;

    let active = true;

    const pullDepth = () => {
      const apiBase = resolveApiBase();
      fetch(`${apiBase}/api/depth/${encodeURIComponent(focusedSym)}`, {
        cache: "no-store",
        headers: getAuthHeaders(),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || !data) return;
          setFetchedDepthState({
            symbol: focusedSym,
            depth:
              Array.isArray(data.depth) && data.depth.length > 0
                ? data.depth
                : undefined,
            bidAskRatio:
              typeof data.bid_ask_ratio === "number"
                ? data.bid_ask_ratio
                : undefined,
          });
        })
        .catch(() => {});
    };

    pullDepth();
    const timer = setInterval(pullDepth, 12000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [focusedSym, showDepthDrawer, getAuthHeaders]);

  const handleSelectWallSymbol = (sym: string) => {
    setSelectedWallSymbol(sym);
    setShowDepthDrawer(true);
  };

  const chipSelectClass =
    "appearance-none rounded-lg border border-edge bg-canvas py-1 pl-2.5 pr-7 font-mono text-[11px] font-medium text-ink transition hover:border-edge-strong focus:border-edge-strong focus:outline-none";

  return (
    <main className="mx-auto max-w-[1600px] space-y-4 px-4 pb-28 pt-4 sm:px-6 md:pb-24">
      {/* Page heading + actions */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold tracking-[-0.02em] text-ink sm:text-xl">
              Live Bid Walls
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-400/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-400">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              {filteredWalls.length} active
            </span>
          </div>
          <p className="mt-0.5 text-xs text-ink-muted">
            Institutional L2 liquidity clusters below mid price · Binance only
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <div className="relative flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <input
              type="text"
              value={searchSymbol}
              onChange={(e) => setSearchSymbol(e.target.value)}
              placeholder="Search token…"
              className="w-full rounded-lg border border-edge bg-panel py-1.5 pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-subtle transition focus:border-edge-strong focus:outline-none sm:w-48"
            />
          </div>

          <button
            onClick={() => setShowDepthDrawer((prev) => !prev)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              showDepthDrawer
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-edge bg-panel text-ink-muted hover:border-edge-strong hover:text-ink"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              L2 Depth{focusedSym ? ` · ${focusedSym}` : ""}
            </span>
            <span className="sm:hidden">Depth</span>
            {showDepthDrawer ? (
              <ChevronUp className="h-3.5 w-3.5 opacity-70" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            )}
          </button>

          <button
            onClick={triggerRefresh}
            title="Refresh Live Walls"
            aria-label="Refresh Live Walls"
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-edge bg-panel p-2 text-ink-muted transition hover:border-edge-strong hover:text-ink active:scale-95"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Filter strip — horizontally scrollable on mobile */}
      <div className="-mx-4 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
        <div className="flex w-max items-center gap-2 text-[11px]">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 font-medium text-amber-300">
            Binance only
          </span>

          <div className="relative flex shrink-0 items-center">
            <select
              value={effectiveMinScore}
              onChange={(e) =>
                setScoreOverride({
                  base: syncedMinScore,
                  val: Number(e.target.value),
                })
              }
              aria-label="Minimum Wall Score"
              className={chipSelectClass}
            >
              {![68, 75, 80, 85].includes(syncedMinScore) && (
                <option value={syncedMinScore}>
                  Score {syncedMinScore}+ (Synced)
                </option>
              )}
              <option value={68}>
                Score 68+ {syncedMinScore === 68 ? "(Synced)" : ""}
              </option>
              <option value={75}>
                Score 75+ {syncedMinScore === 75 ? "(Synced)" : ""}
              </option>
              <option value={80}>
                Score 80+ {syncedMinScore === 80 ? "(Synced)" : ""}
              </option>
              <option value={85}>
                Score 85+ {syncedMinScore === 85 ? "(Synced)" : ""}
              </option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-ink-subtle" />
          </div>

          <div className="relative flex shrink-0 items-center">
            <select
              value={minWallUsd}
              onChange={(e) =>
                setSizeOverride({
                  base: syncedMinWallUsd,
                  val: Number(e.target.value),
                })
              }
              aria-label="Minimum Wall Size USD"
              className={chipSelectClass}
            >
              {![5000, 10000, 15000, 25000].includes(syncedMinWallUsd) && (
                <option value={syncedMinWallUsd}>
                  Min ${syncedMinWallUsd.toLocaleString()} (Synced)
                </option>
              )}
              <option value={5000}>
                Min $5,000 {syncedMinWallUsd === 5000 ? "(Synced)" : ""}
              </option>
              <option value={10000}>
                Min $10,000 {syncedMinWallUsd === 10000 ? "(Synced)" : ""}
              </option>
              <option value={15000}>
                Min $15,000 {syncedMinWallUsd === 15000 ? "(Synced)" : ""}
              </option>
              <option value={25000}>
                Min $25,000 {syncedMinWallUsd === 25000 ? "(Synced)" : ""}
              </option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-ink-subtle" />
          </div>

          <span className="inline-flex shrink-0 items-center rounded-lg border border-edge bg-canvas px-2.5 py-1 font-mono font-medium text-ink-muted">
            Max -{maxProximityPct.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* Collapsible L2 Depth Chart Drawer */}
      <AnimatePresence initial={false}>
        {showDepthDrawer && focusedWall && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden"
          >
            <DepthChart
              symbol={focusedWall.symbol}
              midPrice={focusedWall.mid_price || focusedWall.price * 1.005}
              wallPrice={focusedWall.price}
              wallUsd={focusedWall.usd_value}
              depthData={liveDepth}
              bidAskRatio={liveBidAskRatio}
              height={260}
              headerRight={
                <button
                  onClick={() => setShowDepthDrawer(false)}
                  title="Close Depth Chart"
                  aria-label="Close Depth Chart"
                  className="rounded-md p-1 text-ink-subtle transition hover:bg-panel-3 hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              }
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Primary Focus: Full-Width 3-Column Grid of Walls */}
      <WallTable
        walls={filteredWalls}
        isLoading={isInitialLoading}
        scanning={walls.length === 0}
        selectedSymbol={focusedSym}
        onSelectSymbol={handleSelectWallSymbol}
      />
    </main>
  );
}

export default function LiveWallsPage() {
  return (
    <VipAccessGate>
      <LiveWallsContent />
    </VipAccessGate>
  );
}
