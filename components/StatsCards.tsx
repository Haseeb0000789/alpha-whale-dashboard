// components/StatsCards.tsx
"use client";

import React from "react";
import { SignalStats } from "@/types/types";
import {
  Zap,
  ShieldCheck,
  TrendingUp,
  Target,
  ArrowUpRight,
  ArrowDownRight,
  type LucideIcon,
} from "lucide-react";

interface StatsCardsProps {
  stats: SignalStats | null;
  signalsTodayCount: number;
  activeCoinsCount: number;
  isLoading: boolean;
}

type Accent = "cyan" | "emerald" | "amber" | "teal";

const ACCENTS: Record<Accent, { wash: string; icon: string }> = {
  cyan: {
    wash: "from-cyan-400/[0.07]",
    icon: "text-cyan-400 bg-cyan-400/10",
  },
  emerald: {
    wash: "from-emerald-400/[0.07]",
    icon: "text-emerald-400 bg-emerald-400/10",
  },
  amber: {
    wash: "from-amber-400/[0.06]",
    icon: "text-amber-400 bg-amber-400/10",
  },
  teal: {
    wash: "from-teal-400/[0.06]",
    icon: "text-teal-400 bg-teal-400/10",
  },
};

function KpiCard({
  label,
  icon: Icon,
  accent,
  children,
  footerLabel,
  footerValue,
  aside,
}: {
  label: string;
  icon: LucideIcon;
  accent: Accent;
  children: React.ReactNode;
  footerLabel: React.ReactNode;
  footerValue: React.ReactNode;
  aside?: React.ReactNode;
}) {
  const a = ACCENTS[accent];
  return (
    <div
      className={`card relative overflow-hidden bg-gradient-to-br ${a.wash} to-transparent to-60% p-4`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-md ${a.icon}`}
            >
              <Icon className="h-3 w-3" />
            </span>
            <p className="truncate text-xs font-medium text-ink-muted">{label}</p>
          </div>
          <div className="mt-3">{children}</div>
        </div>
        {aside}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-edge/70 pt-3 text-[11px]">
        <span className="truncate text-ink-muted">{footerLabel}</span>
        <span className="shrink-0 font-mono font-medium text-ink">{footerValue}</span>
      </div>
    </div>
  );
}

function DeltaChip({
  tone,
  children,
}: {
  tone: "up" | "down" | "neutral";
  children: React.ReactNode;
}) {
  const cls =
    tone === "up"
      ? "bg-emerald-400/10 text-emerald-400"
      : tone === "down"
      ? "bg-rose-400/10 text-rose-400"
      : "bg-panel-3 text-ink-muted";
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[11px] font-medium ${cls}`}
    >
      {children}
    </span>
  );
}

export default function StatsCards({
  stats,
  signalsTodayCount,
  isLoading,
}: StatsCardsProps) {
  const winRate = stats?.win_rate_pct ?? 0;
  const tp1Rate = stats?.tp1_rate_pct ?? 0;
  const tp2Rate = stats?.tp2_rate_pct ?? 0;
  const breakevenRate = stats?.breakeven_rate_pct ?? 0;
  const slRate = stats?.sl_rate_pct ?? 0;
  const wallWinRate = stats?.wall_backed_win_rate_pct ?? 0;
  const avgGain = stats?.avg_max_gain_pct ?? 0;
  const avgDd = stats?.avg_max_drawdown_pct ?? 0;
  const finalizedCount = stats?.finalized ?? 0;

  // Without stats from the backend, show "—" rather than a 0.0% that
  // reads like a real (and terrible) result.
  const hasStats = stats !== null;
  const pct = (v: number, digits = 1) => (hasStats ? `${v.toFixed(digits)}%` : "—");

  if (isLoading && !stats) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="card h-[132px] animate-pulse p-4">
            <div className="h-3 w-24 rounded bg-panel-3" />
            <div className="mt-4 h-7 w-28 rounded bg-panel-3/80" />
            <div className="mt-5 h-px w-full bg-edge" />
            <div className="mt-3 h-2.5 w-full rounded bg-panel-3/50" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {/* KPI 1: Total Signals & Finalized Count */}
      <KpiCard
        label="Total Signals · 7D"
        icon={Zap}
        accent="cyan"
        footerLabel="Finalized outcomes"
        footerValue={<span className="text-emerald-400">{hasStats ? `${finalizedCount} tracked` : "—"}</span>}
      >
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-[26px] font-semibold leading-none tracking-tight text-ink">
            {hasStats
              ? (stats?.total_signals ?? signalsTodayCount).toLocaleString()
              : "—"}
          </span>
          <DeltaChip tone="up">+{signalsTodayCount} today</DeltaChip>
        </div>
      </KpiCard>

      {/* KPI 2: Overall Win Rate */}
      <KpiCard
        label="Win Rate · 7D"
        icon={Target}
        accent="emerald"
        footerLabel={
          <>
            Wall-backed WR{" "}
            <span className="font-mono text-cyan-400">{pct(wallWinRate)}</span>
          </>
        }
        footerValue={`TP2 ${pct(tp2Rate)}`}
      >
        <div className="flex flex-wrap items-baseline gap-2">
          <span
            className={`font-mono text-[26px] font-semibold leading-none tracking-tight ${
              hasStats ? "text-emerald-400" : "text-ink"
            }`}
          >
            {pct(winRate)}
          </span>
          <DeltaChip tone="up">
            <ArrowUpRight className="h-3 w-3" />
            TP1 {pct(tp1Rate)}
          </DeltaChip>
        </div>
      </KpiCard>

      {/* KPI 3: Trailing Breakeven Saved vs Stopped Out */}
      <KpiCard
        label="Breakeven Saved"
        icon={ShieldCheck}
        accent="amber"
        footerLabel="Stopped out (SL)"
        footerValue={<span className="text-rose-400">{pct(slRate)}</span>}
      >
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-[26px] font-semibold leading-none tracking-tight text-ink">
            {pct(breakevenRate)}
          </span>
          <DeltaChip tone="neutral">
            {pct(winRate + breakevenRate)} safe
          </DeltaChip>
        </div>
        {/* Outcome distribution bar */}
        <div className="mt-3 flex h-1 w-full overflow-hidden rounded-full bg-panel-3">
          <div
            className="h-full bg-emerald-400"
            style={{ width: `${Math.min(100, Math.max(0, winRate))}%` }}
          />
          <div
            className="h-full bg-amber-400/80"
            style={{ width: `${Math.min(100, Math.max(0, breakevenRate))}%` }}
          />
          <div
            className="h-full bg-rose-400/80"
            style={{ width: `${Math.min(100, Math.max(0, slRate))}%` }}
          />
        </div>
      </KpiCard>

      {/* KPI 4: Average Max Gain (MFE) */}
      <KpiCard
        label="Avg Max Gain (MFE)"
        icon={TrendingUp}
        accent="teal"
        footerLabel="Avg risk-to-reward"
        footerValue={
          <span className="text-teal-300">
            1 : {Math.abs(avgDd) > 0 ? (avgGain / Math.abs(avgDd)).toFixed(2) : "—"}
          </span>
        }
      >
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-[26px] font-semibold leading-none tracking-tight text-ink">
            {hasStats ? `+${avgGain.toFixed(2)}%` : "—"}
          </span>
          <DeltaChip tone="down">
            <ArrowDownRight className="h-3 w-3" />
            {pct(avgDd, 2)} DD
          </DeltaChip>
        </div>
      </KpiCard>
    </div>
  );
}
