// components/SignalTable.tsx
"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Signal,
  SignalOutcomeStatus,
  TimeframeFilter,
  PATTERN_FILTER_OPTIONS,
  formatCryptoPrice,
  formatPatternName,
  formatRelativeTime,
  formatSafeRelativeTime,
  getSyncedNowMs,
  parseUtcTimestampMs,
} from "@/types/types";
import { SignalTableSkeleton } from "./Skeletons";
import { EmptyState } from "./ui/EmptyState";
import {
  Search,
  Filter,
  Trash2,
  ChevronRight,
  Download,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  ArrowUpRight,
  SearchX,
} from "lucide-react";

interface SignalTableProps {
  signals: Signal[];
  isLoading: boolean;
  selectedTf: TimeframeFilter;
  setSelectedTf: (tf: TimeframeFilter) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onSelectSignal: (signal: Signal) => void;
  onBlacklist: (symbol: string) => Promise<void>;
}

export interface SignalCardProps {
  sig: Signal;
  nowMs: number;
  isSpotCard?: boolean;
  onClick?: () => void;
}

const TIMEFRAMES: TimeframeFilter[] = ["ALL", "15m", "1h", "4h", "1d"];

type SortField = "confidence" | "detected_at";

/** Plain-language result, graded the way the backend's win-rate stats grade
 *  it: a win needs TP1, and a trade that timed out without TP1, breakeven or
 *  a stop still counts as a loss ("Loss (expired)"). */
function csvOutcomeLabel(s: Signal): string {
  const status: SignalOutcomeStatus = s.outcome_status || "IN_PLAY";
  if (status === "TP2_HIT") return "Win (TP2)";
  if (status === "TP1_HIT") return "Win (TP1)";
  if (status === "BREAKEVEN") return "Breakeven";
  if (status === "SL_HIT") return "Loss (SL)";
  return s.outcome_finalized ? "Loss (expired)" : "Open";
}

/** A finite number as-is, anything else as an empty cell (never 0). */
function csvNumber(val: number | null | undefined): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

export function exportToCSV(data: Signal[]) {
  if (!data || data.length === 0) return;

  const headers = [
    "Symbol",
    "Pattern",
    "Timeframe",
    "Score",
    "Entry Low",
    "Entry High",
    "Stop Loss",
    "TP1",
    "TP2",
    "Volume Ratio",
    "Status",
    "Detected At",
    "Outcome",
    "Realized PnL %",
    "Max Gain %",
    "Max Drawdown %",
  ];

  const escapeCsvCell = (val: string | number | boolean | undefined | null) => {
    if (val === undefined || val === null) return '""';
    return `"${String(val).replace(/"/g, '""')}"`;
  };

  const rows = data.map((s) =>
    [
      s.symbol.trim().toUpperCase(),
      formatPatternName(s.structure),
      s.timeframe,
      s.confidence.toFixed(1),
      s.entry_low || s.level_price || s.breakout_price || 0,
      s.entry_high || s.breakout_price || 0,
      s.stop_loss || 0,
      s.tp1_price || 0,
      s.tp2_price || 0,
      (s.volume_ratio ?? 1.0).toFixed(2),
      s.is_extended ? "Extended" : "Ready",
      s.detected_at,
      csvOutcomeLabel(s),
      csvNumber(s.realized_pnl_pct),
      csvNumber(s.max_gain_pct),
      csvNumber(s.max_drawdown_pct),
    ]
      .map(escapeCsvCell)
      .join(",")
  );

  const csvContent = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `alpha-terminal-signals-${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function ScoreBadge({ score }: { score: number }) {
  const clamped = Math.min(100, Math.max(0, Math.round(score)));
  const tone =
    clamped >= 80
      ? "bg-emerald-400/10 text-emerald-400"
      : clamped >= 68
      ? "bg-amber-400/10 text-amber-300"
      : "bg-panel-3/70 text-ink-muted";

  return (
    <div
      className={`flex shrink-0 flex-col items-end rounded-lg px-2 py-1 ${tone}`}
      title={`Score ${clamped}/100`}
    >
      <span className="font-mono text-sm font-semibold leading-none">{clamped}</span>
      <span className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.06em] opacity-70">
        Score
      </span>
    </div>
  );
}

function OutcomePill({ sig }: { sig: Signal }) {
  const status: SignalOutcomeStatus = sig.outcome_status || "IN_PLAY";
  const maxGain = sig.max_gain_pct ?? 0;
  const maxDd = sig.max_drawdown_pct ?? 0;
  const pillBase =
    "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium";

  if (status === "TP2_HIT") {
    return (
      <span className={`${pillBase} bg-emerald-400/10 text-emerald-400`}>
        TP2 Hit {maxGain > 0 ? `+${maxGain.toFixed(1)}%` : ""}
      </span>
    );
  }
  if (status === "TP1_HIT") {
    return (
      <span className={`${pillBase} bg-emerald-400/10 text-emerald-400`}>
        TP1 Hit {maxGain > 0 ? `+${maxGain.toFixed(1)}%` : ""}
      </span>
    );
  }
  if (status === "BREAKEVEN") {
    return (
      <span className={`${pillBase} bg-amber-400/10 text-amber-300`}>
        Breakeven {maxGain > 0 ? `(+${maxGain.toFixed(1)}%)` : ""}
      </span>
    );
  }
  if (status === "SL_HIT") {
    return (
      <span className={`${pillBase} bg-rose-400/10 text-rose-400`}>
        SL Hit {maxDd < 0 ? `${maxDd.toFixed(1)}%` : ""}
      </span>
    );
  }
  return (
    <span className={`${pillBase} bg-cyan-400/10 text-cyan-300`}>
      <span className="h-1 w-1 animate-pulse rounded-full bg-cyan-300" />
      In-Play {maxGain > 0 ? `+${maxGain.toFixed(1)}%` : ""}
    </span>
  );
}

export function SignalCard({ sig, nowMs, isSpotCard = false, onClick }: SignalCardProps) {
  const cleanSym = (sig.symbol || "").trim().toUpperCase();

  const rawEntry =
    Number(sig.entry_high) ||
    Number(sig.breakout_price) ||
    Number(sig.entry_low) ||
    Number(sig.level_price) ||
    0;
  const entryVal = rawEntry > 0 ? rawEntry : undefined;
  // No synthetic SL/TP math here — a missing or zero value from the
  // backend stays undefined and renders as formatCryptoPrice's "—".
  const stopLossVal = Number(sig.stop_loss) > 0 ? Number(sig.stop_loss) : undefined;
  const tp1Val = Number(sig.tp1_price) > 0 ? Number(sig.tp1_price) : undefined;
  const tp2Val = Number(sig.tp2_price) > 0 ? Number(sig.tp2_price) : undefined;

  const effectiveNowMs = Math.max(nowMs, getSyncedNowMs());
  const sigTimeMs = parseUtcTimestampMs(sig.detected_at);
  const sigAgeMs = !isNaN(sigTimeMs) ? effectiveNowMs - sigTimeMs : Infinity;
  const isStillInPlay =
    (sig.outcome_status || "IN_PLAY") === "IN_PLAY" && !sig.outcome_finalized;
  const isFresh =
    nowMs > 0 && isStillInPlay && sigAgeMs >= 0 && sigAgeMs < 3600000;

  const tradeStyle =
    sig.trade_style ||
    (sig.timeframe === "4h" || sig.timeframe === "1d" ? "SWING" : "SCALP");

  const tp1Pct =
    entryVal && tp1Val
      ? (((tp1Val - entryVal) / entryVal) * 100).toFixed(1)
      : null;

  const pillClass =
    "rounded bg-panel-3/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && onClick) {
          e.preventDefault();
          onClick();
        }
      }}
      className="group card card-hover flex cursor-pointer flex-col justify-between p-4 lift"
    >
      {/* Top Row: Symbol + Pills + Score */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[15px] font-semibold tracking-tight text-ink">
              <span>{cleanSym}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-ink-subtle transition group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-ink" />
            </span>

            <span className={pillClass}>{sig.timeframe}</span>

            {isSpotCard && (
              <span className={pillClass}>
                {tradeStyle === "SCALP" ? "Scalp" : "Swing"}
              </span>
            )}

            {isFresh && !sig.is_extended && !isSpotCard && (
              <span className="rounded bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-400">
                Fresh
              </span>
            )}
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-subtle">
            <span>{formatSafeRelativeTime(sig.detected_at, nowMs, "Live now")}</span>
            <span className="text-edge-strong">•</span>
            <OutcomePill sig={sig} />
          </div>
        </div>

        <ScoreBadge score={sig.confidence} />
      </div>

      {/* Middle Row: Pattern Name & Minimal Metrics */}
      <div className="my-3 space-y-2 border-y border-edge/70 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-ink-muted">Pattern</span>
          <span className="truncate text-xs font-medium text-ink">
            {formatPatternName(sig.structure)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className={pillClass}>
            Vol {(sig.volume_ratio ?? 2.1).toFixed(1)}x
          </span>

          {sig.taker_buy_ratio ? (
            <span className={pillClass}>
              Buy {Math.round(sig.taker_buy_ratio * 100)}%
            </span>
          ) : null}

          {sig.rs_vs_btc !== undefined && sig.rs_vs_btc !== null && (
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                sig.rs_vs_btc >= 0
                  ? "bg-emerald-400/10 text-emerald-400"
                  : "bg-rose-400/10 text-rose-400"
              }`}
            >
              RS {sig.rs_vs_btc >= 0 ? "+" : ""}
              {sig.rs_vs_btc.toFixed(1)}%
            </span>
          )}

          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
              sig.is_extended
                ? "bg-amber-400/10 text-amber-300"
                : "bg-panel-3/70 text-ink-muted"
            }`}
          >
            {sig.is_extended ? "Extended" : "Ready"}
          </span>
        </div>
      </div>

      {/* Bottom Row: Entry, Stop Loss, TP1 */}
      <div className="grid grid-cols-3 gap-1.5">
        <div className="min-w-0 rounded-lg bg-canvas/50 px-2 py-1.5">
          <span className="block text-[10px] text-ink-subtle">Entry</span>
          <span
            className="mt-0.5 block truncate font-mono text-xs font-medium text-ink"
            title={`$${formatCryptoPrice(entryVal)}`}
          >
            ${formatCryptoPrice(entryVal)}
          </span>
        </div>

        <div className="min-w-0 rounded-lg bg-canvas/50 px-2 py-1.5">
          <span className="block text-[10px] text-ink-subtle">Stop Loss</span>
          <span
            className="mt-0.5 block truncate font-mono text-xs font-medium text-rose-400"
            title={`$${formatCryptoPrice(stopLossVal)}`}
          >
            ${formatCryptoPrice(stopLossVal)}
          </span>
        </div>

        <div className="min-w-0 rounded-lg bg-canvas/50 px-2 py-1.5">
          <span className="block truncate text-[10px] text-ink-subtle">
            TP1{" "}
            <span className="text-emerald-400/70">
              {tp1Pct !== null ? `+${tp1Pct}%` : "N/A"}
            </span>
          </span>
          <span
            className="mt-0.5 block truncate font-mono text-xs font-medium text-emerald-400"
            title={`TP1: $${formatCryptoPrice(tp1Val)} | TP2: $${formatCryptoPrice(tp2Val)}`}
          >
            ${formatCryptoPrice(tp1Val)}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

export default function SignalTable({
  signals,
  isLoading,
  selectedTf,
  setSelectedTf,
  searchQuery,
  setSearchQuery,
  onSelectSignal,
  onBlacklist,
}: SignalTableProps) {
  const [removingSymbol, setRemovingSymbol] = useState<string | null>(null);
  const [selectedPattern, setSelectedPattern] = useState<string>("ALL");
  const [minScore, setMinScore] = useState<number>(0);
  const [sortField, setSortField] = useState<SortField>("confidence");
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const processedSignals = useMemo(() => {
    const filtered = signals.filter((sig) => {
      const matchesPattern =
        selectedPattern === "ALL" ||
        sig.structure.toLowerCase() === selectedPattern.toLowerCase();
      const matchesScore = sig.confidence >= minScore;
      return matchesPattern && matchesScore;
    });

    return [...filtered].sort((a, b) => {
      const comparison =
        sortField === "confidence"
          ? a.confidence - b.confidence
          : (parseUtcTimestampMs(a.detected_at) || 0) -
            (parseUtcTimestampMs(b.detected_at) || 0);
      return sortAsc ? comparison : -comparison;
    });
  }, [signals, selectedPattern, minScore, sortField, sortAsc]);

  const handleBlacklistClick = async (e: React.MouseEvent, symbol: string) => {
    e.stopPropagation();
    const clean = symbol.trim().toUpperCase();
    setRemovingSymbol(clean);
    try {
      await onBlacklist(clean);
    } finally {
      setRemovingSymbol(null);
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 opacity-40 group-hover:opacity-100" />;
    }
    return sortAsc ? (
      <ArrowUp className="h-3 w-3 text-ink" />
    ) : (
      <ArrowDown className="h-3 w-3 text-ink" />
    );
  };

  return (
    <div className="flex flex-col rounded-lg border border-edge bg-panel">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-ink">
            Signals Feed
          </h2>
          <span className="rounded border border-edge bg-panel-2 px-2 py-0.5 font-mono text-[11px] font-semibold text-ink">
            {processedSignals.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search symbol..."
              className="w-40 rounded-lg border border-edge bg-canvas py-1 pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-subtle focus:border-edge-strong focus:outline-none"
            />
          </div>

          <button
            onClick={() => exportToCSV(processedSignals)}
            disabled={processedSignals.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-panel-2 px-2.5 py-1 text-xs font-semibold text-ink transition hover:bg-panel-3 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>

          <div className="flex items-center gap-0.5 rounded-lg border border-edge bg-canvas p-0.5">
            <Filter className="ml-1.5 mr-1 h-3 w-3 text-ink-subtle" />
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                onClick={() => setSelectedTf(tf)}
                className={`rounded px-2 py-0.5 text-xs font-semibold transition ${
                  selectedTf === tf
                    ? "bg-panel-3 text-ink"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-ink-muted" />
            <span className="text-ink-muted">Pattern:</span>
            <select
              value={selectedPattern}
              onChange={(e) => setSelectedPattern(e.target.value)}
              className="rounded-lg border border-edge bg-canvas px-2 py-1 text-xs font-medium text-ink focus:outline-none"
            >
              {PATTERN_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-ink-muted">Min Score:</span>
            <input
              type="range"
              min={0}
              max={100}
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              style={{ "--range-pct": `${minScore}%` } as React.CSSProperties}
              className="range-slider w-24"
            />
            <span className="rounded border border-edge bg-panel-2 px-1.5 py-0.5 font-mono text-[11px] font-bold text-ink">
              {minScore}+
            </span>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead className="border-b border-edge bg-canvas text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            <tr>
              <th className="py-3 pl-4 pr-3">
                <button
                  onClick={() => handleSort("detected_at")}
                  className="group flex items-center gap-1.5 uppercase"
                >
                  <span>Symbol</span>
                  {renderSortIcon("detected_at")}
                </button>
              </th>
              <th className="px-3 py-3">Pattern & Flow</th>
              <th className="px-3 py-3">TF</th>
              <th className="px-3 py-3">
                <button
                  onClick={() => handleSort("confidence")}
                  className="group flex items-center gap-1.5 uppercase"
                >
                  <span>Score</span>
                  {renderSortIcon("confidence")}
                </button>
              </th>
              <th className="px-3 py-3">Entry</th>
              <th className="px-3 py-3">Stop Loss</th>
              <th className="px-3 py-3">TP1</th>
              <th className="px-3 py-3">Status</th>
              <th className="py-3 pl-2 pr-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-edge/60 text-xs">
            {isLoading && signals.length === 0 ? (
              <SignalTableSkeleton rows={6} />
            ) : processedSignals.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-4">
                  <EmptyState
                    bare
                    compact
                    icon={SearchX}
                    title="No signals found"
                    description="No signals match your current filter criteria."
                  />
                </td>
              </tr>
            ) : (
              <AnimatePresence initial={false}>
                {processedSignals.map((sig) => {
                  const cleanSym = sig.symbol.trim().toUpperCase();
                  const entryLow =
                    sig.entry_low || sig.level_price || sig.breakout_price;
                  const entryHigh = sig.entry_high || sig.breakout_price;
                  const isBeingRemoved = removingSymbol === cleanSym;

                  return (
                    <motion.tr
                      key={`${cleanSym}-${sig.timeframe}-${sig.detected_at || ""}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: isBeingRemoved ? 0.35 : 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => onSelectSignal(sig)}
                      className="group cursor-pointer transition hover:bg-panel-2"
                    >
                      <td className="py-3 pl-4 pr-3">
                        <div className="flex flex-col">
                          <Link
                            href={`/coin/${encodeURIComponent(cleanSym)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-sm font-semibold text-ink transition hover:text-ink"
                          >
                            <span>{cleanSym}</span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-ink-subtle" />
                          </Link>
                          <span className="text-[11px] text-ink-subtle">
                            {formatRelativeTime(sig.detected_at)}
                          </span>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <div className="flex flex-col gap-1">
                          <span className="font-semibold text-ink">
                            {formatPatternName(sig.structure)}
                          </span>
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="rounded border border-edge bg-panel-2 px-1.5 py-0.5 font-mono text-[10px] text-ink">
                              Vol {(sig.volume_ratio ?? 2.0).toFixed(1)}x
                            </span>
                            {sig.taker_buy_ratio ? (
                              <span className="rounded border border-edge bg-panel-2 px-1.5 py-0.5 font-mono text-[10px] text-ink">
                                Buy {Math.round(sig.taker_buy_ratio * 100)}%
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3">
                        <span className="rounded border border-edge bg-panel-2 px-2 py-0.5 font-mono text-xs font-bold text-ink">
                          {sig.timeframe}
                        </span>
                      </td>

                      <td className="px-3 py-3 font-mono text-xs font-bold text-ink">
                        {sig.confidence.toFixed(0)}
                      </td>

                      <td className="px-3 py-3 font-mono text-ink">
                        ${formatCryptoPrice(entryHigh || entryLow)}
                      </td>

                      <td className="px-3 py-3 font-mono text-rose-400">
                        ${formatCryptoPrice(sig.stop_loss)}
                      </td>

                      <td className="px-3 py-3 font-mono font-bold text-emerald-400">
                        ${formatCryptoPrice(sig.tp1_price)}
                      </td>

                      <td className="px-3 py-3">
                        <span className="inline-flex items-center rounded border border-edge bg-panel-2 px-2 py-0.5 text-[11px] font-medium text-ink">
                          {sig.is_extended ? "Extended" : "Ready"}
                        </span>
                      </td>

                      <td className="py-3 pl-2 pr-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={(e) => handleBlacklistClick(e, cleanSym)}
                            disabled={isBeingRemoved}
                            className="rounded border border-edge bg-panel-2 p-1.5 text-ink-muted transition hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <span className="inline-flex items-center gap-0.5 rounded border border-edge bg-panel-2 px-2 py-1 text-xs font-medium text-ink group-hover:border-edge-strong">
                            Chart
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
