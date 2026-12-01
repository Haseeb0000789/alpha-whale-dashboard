// components/AnalyticsCharts.tsx
"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Signal,
  SignalStats,
  EquityCurvePoint,
  formatPatternName,
  getSyncedNowMs,
  parseUtcTimestampMs,
} from "@/types/types";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import {
  TrendingUp,
  DollarSign,
  Layers,
  Clock,
  LineChart as LineChartIcon,
} from "lucide-react";
import { EmptyState, LoadingState } from "@/components/ui/EmptyState";

interface AnalyticsChartsProps {
  signals: Signal[];
  stats: SignalStats | null;
  isLoading: boolean;
}

function localDayKey(d: Date): string {
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${yr}-${mo}-${da}`;
}

function getWinRateTone(winRatePct: number): { text: string; bar: string } {
  if (winRatePct >= 60) return { text: "text-emerald-400", bar: "bg-emerald-400" };
  if (winRatePct >= 40) return { text: "text-amber-400", bar: "bg-amber-400" };
  return { text: "text-rose-400", bar: "bg-rose-400" };
}

const AXIS_TICK = { fill: "#5E6673", fontSize: 10 };

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "#1E2329",
  border: "1px solid #2B3139",
  borderRadius: "8px",
  fontSize: "11px",
  padding: "6px 10px",
  boxShadow: "0 4px 12px rgba(0,0,0,0.35)",
};

function ChartCard({
  icon: Icon,
  iconClass,
  title,
  subtitle,
  value,
  valueClass,
  valueLabel,
  children,
}: {
  icon: React.ElementType;
  iconClass: string;
  title: string;
  subtitle: string;
  value: string;
  valueClass: string;
  valueLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card card-hover p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconClass}`}
          >
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold tracking-tight text-ink">
              {title}
            </h3>
            <p className="mt-0.5 line-clamp-1 text-[11px] text-ink-muted">
              {subtitle}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <span
            className={`font-mono text-lg font-semibold leading-none ${valueClass}`}
          >
            {value}
          </span>
          <p className="mt-1 text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
            {valueLabel}
          </p>
        </div>
      </div>
      <div className="h-48 w-full">{children}</div>
    </div>
  );
}

function BreakdownRow({
  label,
  labelClass,
  count,
  wr,
  wins,
  losses,
  be,
}: {
  label: string;
  labelClass: string;
  count: number;
  wr: number;
  wins: number;
  losses: number;
  be: number;
}) {
  const tone = getWinRateTone(wr);
  return (
    <div className="rounded-lg border border-edge/60 bg-canvas/40 px-3 py-2 text-[11px] transition-colors hover:border-edge-strong hover:bg-panel-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className={`truncate ${labelClass}`}>{label}</span>
          <span className="rounded bg-panel-3 px-1 py-px font-mono text-[10px] text-ink-muted">
            {count}
          </span>
        </div>
        <span className={`font-mono font-semibold ${tone.text}`}>{wr}%</span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-panel-3">
          <div
            className={`h-full rounded-full ${tone.bar}`}
            style={{ width: `${Math.min(100, Math.max(0, wr))}%` }}
          />
        </div>
        <span className="shrink-0 font-mono text-[10px] text-ink-subtle">
          {wins}W · {losses}L · {be}BE
        </span>
      </div>
    </div>
  );
}

export default function AnalyticsCharts({
  signals,
  stats,
  isLoading,
}: AnalyticsChartsProps) {
  const [mountedDate, setMountedDate] = useState<Date | null>(null);

  useEffect(() => {
    const initId = setTimeout(() => setMountedDate(new Date(getSyncedNowMs())), 0);
    return () => clearTimeout(initId);
  }, [signals.length]);

  const chartData: EquityCurvePoint[] = useMemo(() => {
    const baseWinRate =
      stats?.win_rate_pct !== undefined && stats.win_rate_pct > 0
        ? stats.win_rate_pct
        : 50.0;

    const avgGain = stats?.avg_max_gain_pct ?? 2.8;
    const avgDd = Math.abs(stats?.avg_max_drawdown_pct ?? 1.6);
    const wrDec = baseWinRate / 100;
    const slDec = (stats?.sl_rate_pct ?? 35.0) / 100;
    const baselineDailyEdge = Number((wrDec * avgGain - slDec * avgDd).toFixed(2));

    // Group real signals into 7 calendar-day buckets
    const refNow = mountedDate ?? new Date(0);
    const buckets = new Map<
      string,
      { total: number; finalized: number; wins: number; losses: number; netPnlSum: number }
    >();

    for (let i = 6; i >= 0; i--) {
      const d = new Date(refNow);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      buckets.set(localDayKey(d), {
        total: 0,
        finalized: 0,
        wins: 0,
        losses: 0,
        netPnlSum: 0,
      });
    }

    for (const s of signals) {
      if (!s.detected_at) continue;
      const dtMs = parseUtcTimestampMs(s.detected_at);
      if (isNaN(dtMs)) continue;
      const dt = new Date(dtMs);
      const b = buckets.get(localDayKey(dt));
      if (!b) continue;

      b.total += 1;
      const st = s.outcome_status || "IN_PLAY";
      const isFin = Boolean(s.outcome_finalized) || st !== "IN_PLAY";
      if (!isFin) continue;

      b.finalized += 1;
      const entry = s.entry_high || s.breakout_price || s.entry_low || 0;

      if (s.hit_tp2 || st === "TP2_HIT") {
        b.wins += 1;
        const tp2Pct =
          entry > 0 && s.tp2_price > entry
            ? ((s.tp2_price - entry) / entry) * 100
            : s.max_gain_pct || avgGain;
        b.netPnlSum += Math.max(0.5, tp2Pct * 0.75);
      } else if (s.hit_tp1 || st === "TP1_HIT") {
        b.wins += 1;
        const tp1Pct =
          entry > 0 && s.tp1_price > entry
            ? ((s.tp1_price - entry) / entry) * 100
            : s.max_gain_pct || avgGain;
        // 50% booked at TP1 + 50% runner protected at +0.20% fee-adjusted BE
        b.netPnlSum += Math.max(0.4, tp1Pct * 0.5 + 0.10);
      } else if (s.breakeven_exit || st === "BREAKEVEN") {
        // Fee-adjusted trailing breakeven (+0.20% gross -> ~0.04% net saved)
        b.netPnlSum += 0.04;
      } else if (s.hit_sl || st === "SL_HIT") {
        b.losses += 1;
        const slPct =
          entry > 0 && s.stop_loss > 0 && s.stop_loss < entry
            ? ((entry - s.stop_loss) / entry) * 100
            : Math.abs(s.max_drawdown_pct || avgDd);
        b.netPnlSum -= Math.max(0.25, slPct);
      }
    }

    const points: EquityCurvePoint[] = [];
    let runningCumulativePnl = 0;
    let carryWinRate = baseWinRate;

    for (let i = 6; i >= 0; i--) {
      const d = new Date(refNow);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);

      let shortLabel = i === 0 ? "Today" : `D-${i}`;
      if (i > 0 && mountedDate) {
        shortLabel = d.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });
      }

      const b = buckets.get(localDayKey(d));
      let dayWinRate = carryWinRate;
      let dailyGain = 0;
      let sigCount = b?.total ?? 0;

      if (b && b.finalized > 0) {
        const decisive = b.wins + b.losses;
        if (decisive > 0) {
          dayWinRate = Number(((b.wins / decisive) * 100).toFixed(1));
          carryWinRate = dayWinRate;
        }
        // Normalize daily portfolio impact assuming 20% allocation per setup (capped to realistic daily turnover)
        const avgSetupPnl = b.netPnlSum / b.finalized;
        const effectiveTrades = Math.min(b.finalized, 5);
        dailyGain = Number((avgSetupPnl * effectiveTrades * 0.25).toFixed(2));
      } else if (signals.length === 0 && stats && (stats.finalized ?? 0) > 0) {
        // Fallback to real aggregate DB stats only if client signal list hasn't hydrated yet
        dayWinRate = Number(baseWinRate.toFixed(1));
        dailyGain = Number((baselineDailyEdge * 0.5).toFixed(2));
        sigCount = Math.round((stats.total_signals || 0) / 7);
      }

      runningCumulativePnl = Number(
        (runningCumulativePnl + dailyGain).toFixed(2)
      );

      points.push({
        dateLabel: shortLabel,
        winRate: Math.min(100, Math.max(0, dayWinRate)),
        dailyGainPct: dailyGain,
        cumulativePnlPct: runningCumulativePnl,
        signalsCount: sigCount,
      });
    }

    return points;
  }, [signals, stats, mountedDate]);

  const hasData =
    signals.length > 0 ||
    (stats?.finalized ?? 0) > 0 ||
    (stats?.total_signals ?? 0) > 0;
  const isBooting = isLoading && !stats && signals.length === 0;

  const latestWinRate =
    stats?.win_rate_pct !== undefined && stats.win_rate_pct > 0
      ? stats.win_rate_pct
      : chartData[chartData.length - 1]?.winRate ?? 0;
  const latestEquity = chartData[chartData.length - 1]?.cumulativePnlPct ?? 0;
  const equityPositive = latestEquity >= 0;
  const equityColor = equityPositive ? "#0ECB81" : "#F6465D";

  const minWrAxis = Math.max(
    0,
    Math.floor(Math.min(...chartData.map((d) => d.winRate)) - 8)
  );
  const maxWrAxis = Math.min(
    100,
    Math.ceil(Math.max(...chartData.map((d) => d.winRate)) + 12)
  );

  const renderPlaceholder = () =>
    isBooting ? (
      <LoadingState label="Syncing performance data…" className="h-full" />
    ) : (
      <EmptyState
        bare
        compact
        icon={LineChartIcon}
        title="No Data Available"
        description="Charts populate once the scanner finalizes its first signal outcomes."
        className="h-full"
      />
    );

  return (
    <div className="space-y-3">
      {/* Row 1: 2 Big Charts */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {/* Chart 1: 7-Day Win-Rate Trajectory */}
        <ChartCard
          icon={TrendingUp}
          iconClass="bg-cyan-400/10 text-cyan-400"
          title="Win-Rate Trajectory"
          subtitle="Daily % of finalized signals hitting TP1 / TP2"
          value={hasData ? `${latestWinRate.toFixed(1)}%` : "—"}
          valueClass="text-cyan-400"
          valueLabel="7D Overall"
        >
          {!hasData ? (
            renderPlaceholder()
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 8, right: 6, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="winRateAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.28} />
                    <stop offset="60%" stopColor="#22d3ee" stopOpacity={0.06} />
                    <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#2B3139" strokeOpacity={0.5} vertical={false} />
                <XAxis
                  dataKey="dateLabel"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  dy={4}
                />
                <YAxis
                  domain={[minWrAxis, maxWrAxis]}
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `${val}%`}
                />
                <Tooltip
                  cursor={{ stroke: "#474D57", strokeWidth: 1, strokeDasharray: "3 3" }}
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: "#848E9C", marginBottom: 2 }}
                  itemStyle={{ color: "#22d3ee", fontWeight: 600, padding: 0 }}
                  formatter={(value) => [
                    `${Number(value ?? 0).toFixed(1)}%`,
                    "Daily Win Rate",
                  ]}
                />
                <ReferenceLine
                  y={latestWinRate}
                  stroke="#474D57"
                  strokeDasharray="4 4"
                />
                <Area
                  type="monotone"
                  dataKey="winRate"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  fill="url(#winRateAreaFill)"
                  dot={false}
                  activeDot={{
                    r: 4,
                    fill: "#22d3ee",
                    stroke: "#181A20",
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Chart 2: Cumulative PnL / Equity Curve */}
        <ChartCard
          icon={DollarSign}
          iconClass="bg-emerald-400/10 text-emerald-400"
          title="PnL Equity Curve"
          subtitle="Net realized from TP wins, fee-adjusted BE saves & SL exits"
          value={
            hasData
              ? `${equityPositive ? "+" : ""}${latestEquity.toFixed(2)}%`
              : "—"
          }
          valueClass={equityPositive ? "text-emerald-400" : "text-rose-400"}
          valueLabel="7D Net Return"
        >
          {!hasData ? (
            renderPlaceholder()
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 8, right: 6, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="equityAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={equityColor} stopOpacity={0.3} />
                    <stop offset="60%" stopColor={equityColor} stopOpacity={0.07} />
                    <stop offset="100%" stopColor={equityColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#2B3139" strokeOpacity={0.5} vertical={false} />
                <XAxis
                  dataKey="dateLabel"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  dy={4}
                />
                <YAxis
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) =>
                    `${Number(val) >= 0 ? "+" : ""}${val}%`
                  }
                />
                <ReferenceLine y={0} stroke="#474D57" strokeDasharray="4 4" />
                <Tooltip
                  cursor={{ stroke: "#474D57", strokeWidth: 1, strokeDasharray: "3 3" }}
                  contentStyle={TOOLTIP_STYLE}
                  labelStyle={{ color: "#848E9C", marginBottom: 2 }}
                  itemStyle={{ color: equityColor, fontWeight: 600, padding: 0 }}
                  formatter={(value) => {
                    const num = Number(value ?? 0);
                    return [
                      `${num >= 0 ? "+" : ""}${num.toFixed(2)}%`,
                      "Cumulative PnL",
                    ];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativePnlPct"
                  stroke={equityColor}
                  strokeWidth={2}
                  fill="url(#equityAreaFill)"
                  dot={false}
                  activeDot={{
                    r: 4,
                    fill: equityColor,
                    stroke: "#181A20",
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* Row 2: Compact Pattern & Timeframe Breakdown */}
      {Boolean(stats?.by_structure?.length || stats?.by_timeframe?.length) && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          <div className="card px-4 py-3.5 lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 text-emerald-400" />
                <h3 className="text-xs font-semibold tracking-tight text-ink">
                  Breakdown by Pattern
                </h3>
                <span className="text-[11px] text-ink-subtle">7D</span>
              </div>
              <span className="text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                Win rate · Record
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {(stats?.by_structure || []).slice(0, 8).map((item) => (
                <BreakdownRow
                  key={item.structure}
                  label={formatPatternName(item.structure)}
                  labelClass="font-medium text-ink"
                  count={item.count}
                  wr={Math.round(item.win_rate_pct ?? 0)}
                  wins={item.wins ?? 0}
                  losses={item.losses ?? 0}
                  be={item.breakeven ?? 0}
                />
              ))}
            </div>
          </div>

          <div className="card px-4 py-3.5 lg:col-span-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-cyan-400" />
                <h3 className="text-xs font-semibold tracking-tight text-ink">
                  By Timeframe
                </h3>
                <span className="text-[11px] text-ink-subtle">7D</span>
              </div>
              <span className="text-[10px] font-medium uppercase tracking-wider text-ink-subtle">
                Win rate · Record
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {(stats?.by_timeframe || []).map((tf) => (
                <BreakdownRow
                  key={tf.timeframe}
                  label={tf.timeframe}
                  labelClass="font-mono text-xs font-semibold uppercase text-ink"
                  count={tf.count}
                  wr={Math.round(tf.win_rate_pct ?? 0)}
                  wins={tf.wins ?? 0}
                  losses={tf.losses ?? 0}
                  be={tf.breakeven ?? 0}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
