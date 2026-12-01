// components/WallTable.tsx
"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  BidWall,
  formatCryptoPrice,
  formatSafeRelativeTime,
  getSyncedNowMs,
  parseUtcTimestampMs,
} from "@/types/types";
import { WallCardsSkeleton } from "./Skeletons";
import { EmptyState } from "./ui/EmptyState";
import { SegmentPill, segmentClass } from "./ui/Segmented";
import {
  ArrowUpDown,
  Layers,
  ArrowUpRight,
  BarChart3,
} from "lucide-react";

interface WallTableProps {
  walls: BidWall[];
  isLoading: boolean;
  selectedSymbol?: string;
  onSelectSymbol?: (symbol: string) => void;
  onBlacklist?: (symbol: string) => Promise<void>;
  /** True when the live feed itself has no walls (vs. all filtered out) */
  scanning?: boolean;
}

type SortKey =
  | "newest"
  | "relevance"
  | "proximity"
  | "usd_value"
  | "respect_rate";

/** Returns null when no respect-rate data exists (never an assumed value). */
function normalizeRespectPct(raw?: number | null): number | null {
  if (raw === undefined || raw === null) return null;
  return raw <= 1 ? Math.round(raw * 100) : Math.round(raw);
}

export default function WallTable({
  walls,
  isLoading,
  selectedSymbol,
  onSelectSymbol,
  scanning = false,
}: WallTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("newest");
  const [nowMs, setNowMs] = useState<number>(0);

  useEffect(() => {
    const initId = setTimeout(() => setNowMs(getSyncedNowMs()), 0);
    const id = setInterval(() => setNowMs(getSyncedNowMs()), 5000);
    return () => {
      clearTimeout(initId);
      clearInterval(id);
    };
  }, [walls.length]);

  const sortedWalls = useMemo(() => {
    const map = new Map<string, BidWall>();
    for (const w of walls) {
      const cleanSym = w.symbol.trim().toUpperCase();
      const existing = map.get(cleanSym);
      if (!existing) {
        map.set(cleanSym, w);
      } else {
        const preservedFirst =
          existing.first_detected_at ||
          w.first_detected_at ||
          existing.detected_at ||
          w.detected_at;
        if (
          (w.relevance_score ?? 0) > (existing.relevance_score ?? 0) ||
          w.usd_value > existing.usd_value
        ) {
          map.set(cleanSym, {
            ...w,
            first_detected_at: preservedFirst,
            detected_at: preservedFirst,
          });
        } else if (preservedFirst && !existing.first_detected_at) {
          map.set(cleanSym, {
            ...existing,
            first_detected_at: preservedFirst,
            detected_at: preservedFirst,
          });
        }
      }
    }

    const list = Array.from(map.values());
    return list.sort((a, b) => {
      const symA = a.symbol.trim().toUpperCase();
      const symB = b.symbol.trim().toUpperCase();

      if (sortKey === "newest") {
        const tsA = parseUtcTimestampMs(
          a.first_detected_at || a.detected_at || a.last_seen || a.last_seen_at
        );
        const tsB = parseUtcTimestampMs(
          b.first_detected_at || b.detected_at || b.last_seen || b.last_seen_at
        );
        const safeA = isNaN(tsA) ? 0 : tsA;
        const safeB = isNaN(tsB) ? 0 : tsB;
        if (safeB !== safeA) return safeB - safeA;
        if (b.usd_value !== a.usd_value) return b.usd_value - a.usd_value;
        return symA.localeCompare(symB);
      }

      if (sortKey === "relevance") {
        const relA = Math.round((a.relevance_score ?? a.entry_score ?? 50) / 2) * 2;
        const relB = Math.round((b.relevance_score ?? b.entry_score ?? 50) / 2) * 2;
        if (relB !== relA) return relB - relA;
        const distDiff =
          Math.round(((a.distance_pct ?? 1) - (b.distance_pct ?? 1)) * 10) / 10;
        if (distDiff !== 0) return distDiff;
        return symA.localeCompare(symB);
      }

      if (sortKey === "proximity") {
        const diff = (a.distance_pct ?? 99) - (b.distance_pct ?? 99);
        if (Math.abs(diff) > 0.02) return diff;
        return symA.localeCompare(symB);
      }

      if (sortKey === "usd_value") {
        if (b.usd_value !== a.usd_value) return b.usd_value - a.usd_value;
        return symA.localeCompare(symB);
      }

      // Walls without respect data sort after walls that have it
      const respDiff =
        (normalizeRespectPct(b.respect_rate) ?? -1) -
        (normalizeRespectPct(a.respect_rate) ?? -1);
      if (respDiff !== 0) return respDiff;
      if (b.usd_value !== a.usd_value) return b.usd_value - a.usd_value;
      return symA.localeCompare(symB);
    });
  }, [walls, sortKey]);

  const formatExchange = (ex: string) =>
    (ex || "binance_alpha").replace("_", " ").toUpperCase();

  return (
    <div className="space-y-3">
      {/* Slim Sort Sub-Bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span className="hidden text-[11px] text-ink-muted sm:inline">
          Click any wall card to inspect its live L2 order book depth
        </span>

        <div className="-mx-4 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
          <div className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-lg border border-edge bg-panel p-0.5 text-[11px]">
            <ArrowUpDown className="ml-1.5 mr-1 h-3 w-3 shrink-0 text-ink-subtle" />
            {(
              [
                ["newest", "Newest"],
                ["relevance", "Relevant"],
                ["proximity", "Closest %"],
                ["usd_value", "Size ($)"],
                ["respect_rate", "Respect %"],
              ] as [SortKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setSortKey(key)}
                className={segmentClass(sortKey === key)}
                aria-pressed={sortKey === key}
              >
                {sortKey === key && <SegmentPill id="walls-sort" />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3-Column Grid Layout for Walls */}
      {isLoading && sortedWalls.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <WallCardsSkeleton count={6} />
        </div>
      ) : sortedWalls.length === 0 ? (
        scanning ? (
          <EmptyState
            live
            title="Scanning order books…"
            description="No Binance bid walls are live right now. Institutional walls appear here the moment the scanner detects them."
          />
        ) : (
          <EmptyState
            icon={Layers}
            title="No walls match your filters"
            description="Live walls exist, but none meet the current score, size and distance thresholds. Try a lower min score or wall size."
          />
        )
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence initial={false}>
            {sortedWalls.map((wall) => {
              const cleanSym = wall.symbol.trim().toUpperCase();
              const respectPct = normalizeRespectPct(wall.respect_rate);
              const rawScore =
                wall.score ??
                wall.wall_score ??
                wall.entry_score ??
                wall.relevance_score;
              const wallScore =
                typeof rawScore === "number" ? Math.round(rawScore) : null;
              const distPct =
                typeof wall.distance_pct === "number" ? wall.distance_pct : null;
              const midPrice =
                wall.mid_price ||
                (distPct !== null ? wall.price * (1 + distPct / 100) : undefined);
              const firstDetectedIso =
                wall.first_detected_at ||
                wall.detected_at ||
                wall.last_seen ||
                wall.last_seen_at;
              const detectedMs = parseUtcTimestampMs(firstDetectedIso);
              const ageSeconds =
                nowMs > 0 && !isNaN(detectedMs) && detectedMs > 0
                  ? Math.max(
                      0,
                      Math.floor(
                        (Math.max(nowMs, getSyncedNowMs()) - detectedMs) / 1000
                      )
                    )
                  : 9999;
              const isNewWall = nowMs > 0 && ageSeconds <= 120;
              const isSelected =
                selectedSymbol &&
                selectedSymbol.trim().toUpperCase() === cleanSym;

              const exWalls =
                wall.exchange_walls && wall.exchange_walls.length > 0
                  ? wall.exchange_walls
                  : [
                      {
                        exchange: wall.exchange,
                        price: wall.price,
                        usd_value: wall.usd_value,
                        distance_pct: distPct ?? undefined,
                      },
                    ];

              return (
                <motion.div
                  key={cleanSym}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                  onClick={() => onSelectSymbol && onSelectSymbol(cleanSym)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && onSelectSymbol) {
                      e.preventDefault();
                      onSelectSymbol(cleanSym);
                    }
                  }}
                  className={`group card card-hover relative flex cursor-pointer flex-col justify-between overflow-hidden p-4 lift ${
                    isSelected
                      ? "!border-emerald-500/50 !bg-emerald-500/[0.04]"
                      : isNewWall
                      ? "border-emerald-500/30"
                      : ""
                  }`}
                >
                  {/* Header: Symbol + Mid Price & USD Value + Distance */}
                  <div className="flex items-start justify-between gap-2 border-b border-edge/70 pb-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="relative flex h-2 w-2 shrink-0">
                          {isNewWall && (
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                          )}
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                        </span>
                        <Link
                          href={`/coin/${encodeURIComponent(cleanSym)}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[15px] font-semibold tracking-tight text-ink transition hover:text-emerald-300"
                        >
                          <span>
                            {cleanSym}
                            <span className="text-ink-subtle">/USDT</span>
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-ink-subtle" />
                        </Link>
                        {isNewWall && (
                          <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-emerald-300">
                            New
                          </span>
                        )}
                        {wallScore !== null && (
                          <span className="rounded bg-panel-3/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
                            {wallScore} pts
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 font-mono text-xs">
                        <span className="text-ink-subtle">Mid</span>
                        <span className="font-medium text-ink">
                          ${formatCryptoPrice(midPrice)}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="font-mono text-[15px] font-semibold text-emerald-400">
                        ${wall.usd_value.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                      </div>
                      <span className="mt-0.5 inline-block font-mono text-[11px] text-ink-muted">
                        {distPct !== null ? `-${distPct.toFixed(2)}% away` : "Distance —"}
                      </span>
                    </div>
                  </div>

                  {/* Per-Exchange Breakdown */}
                  <div className="my-3 space-y-1 font-mono text-xs">
                    {exWalls.slice(0, 3).map((ew, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-2 rounded-md bg-canvas/50 px-2.5 py-1.5"
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate font-sans text-[10px] font-medium uppercase tracking-wide text-ink-muted">
                            {formatExchange(ew.exchange)}
                          </span>
                          <span className="font-medium text-emerald-400">
                            ${ew.usd_value.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                          </span>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="font-medium text-ink">
                            @${formatCryptoPrice(ew.price)}
                          </span>{" "}
                          <span className="text-[11px] text-ink-subtle">
                            {(() => {
                              const d = ew.distance_pct ?? distPct;
                              return d !== null && d !== undefined ? `-${d.toFixed(2)}%` : "—";
                            })()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Footer: Respect Rate & L2 Depth Inspect Action */}
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-ink-muted">Respect</span>
                      <div className="h-1 w-12 overflow-hidden rounded-full bg-panel-3">
                        <div
                          className="h-full rounded-full bg-emerald-400"
                          style={{ width: `${Math.min(100, respectPct ?? 0)}%` }}
                        />
                      </div>
                      <strong className="font-mono font-medium text-ink">
                        {respectPct !== null ? `${respectPct}%` : "—"}
                      </strong>
                      <span className="text-edge-strong">•</span>
                      <span
                        className={`truncate ${
                          isNewWall
                            ? "font-mono font-medium text-emerald-400"
                            : "text-ink-subtle"
                        }`}
                      >
                        {formatSafeRelativeTime(firstDetectedIso, nowMs, "Live")}
                      </span>
                    </div>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-panel-3/60 px-2 py-0.5 text-[10px] font-medium text-ink-muted transition group-hover:bg-emerald-400/10 group-hover:text-emerald-300">
                      <BarChart3 className="h-3 w-3" />
                      <span>Depth</span>
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
