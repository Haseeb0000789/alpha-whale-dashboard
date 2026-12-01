// app/page.tsx
"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import StatsCards from "@/components/StatsCards";
import AnalyticsCharts from "@/components/AnalyticsCharts";
import { useDashboardSocket } from "@/context/DashboardSocketContext";
import { getSyncedNowMs, parseUtcTimestampMs } from "@/types/types";
import { Zap, Shield, ArrowUpRight, Lock } from "lucide-react";

export default function DashboardOverviewPage() {
  const { signals, spotSignals, stats, walls, authRole, isInitialLoading } =
    useDashboardSocket();
  const [startOfDay, setStartOfDay] = useState<Date | null>(null);

  useEffect(() => {
    const initId = setTimeout(() => {
      const now = new Date(getSyncedNowMs());
      now.setHours(0, 0, 0, 0);
      setStartOfDay(now);
    }, 0);
    return () => clearTimeout(initId);
  }, [signals.length]);

  const signalsTodayCount = useMemo(() => {
    if (!startOfDay) return stats?.total_signals ?? 0;
    const startMs = startOfDay.getTime();
    const liveCount = signals.filter((s) => {
      const ts = parseUtcTimestampMs(s.detected_at);
      return !isNaN(ts) && ts >= startMs;
    }).length;
    return liveCount > 0 ? liveCount : (stats?.total_signals ?? 0);
  }, [signals, startOfDay, stats]);

  const activeCoinsCount = useMemo(() => {
    const uniqueSyms = new Set<string>();
    for (const w of walls)
      if (w.symbol) uniqueSyms.add(w.symbol.trim().toUpperCase());
    for (const s of signals)
      if (s.symbol) uniqueSyms.add(s.symbol.trim().toUpperCase());
    for (const s of spotSignals)
      if (s.symbol) uniqueSyms.add(s.symbol.trim().toUpperCase());
    if (uniqueSyms.size > 0) return uniqueSyms.size;
    return stats?.by_structure?.reduce((acc, item) => acc + item.count, 0) ?? 24;
  }, [walls, signals, spotSignals, stats]);

  return (
    <main className="mx-auto max-w-[1600px] space-y-3 px-4 pb-28 pt-4 sm:px-6 md:pb-24">
      {/* Page heading */}
      <div className="flex flex-wrap items-end justify-between gap-2 pb-1">
        <div>
          <h1 className="text-lg font-semibold tracking-[-0.02em] text-ink sm:text-xl">
            Market Overview
          </h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            7-day performance of the 4-Pillar signal engine &amp; L2 wall radar
          </p>
        </div>
        <span className="hidden items-center gap-1.5 rounded-md border border-edge bg-panel px-2 py-1 font-mono text-[11px] text-ink-muted sm:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {activeCoinsCount} assets tracked
        </span>
      </div>

      {/* Freemium VIP Call-To-Action Banner for Unauthenticated Visitors */}
      {!authRole && (
        <Link
          href="/signals"
          className="group flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/20 bg-gradient-to-r from-amber-500/[0.07] via-panel to-panel px-4 py-3 text-xs transition-colors hover:border-amber-500/40"
        >
          <div className="flex items-center gap-2.5 text-ink">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400/10">
              <Lock className="h-3.5 w-3.5 text-amber-400" />
            </span>
            <span className="font-medium">
              Live Signals &amp; L2 Whale Walls are VIP-only
              <span className="hidden text-ink-muted sm:inline"> — unlock real-time access</span>
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-semibold text-canvas transition-colors group-hover:bg-amber-300">
            <span>Enter VIP Key</span>
            <ArrowUpRight className="h-3 w-3" />
          </span>
        </Link>
      )}

      <StatsCards
        stats={stats}
        signalsTodayCount={signalsTodayCount}
        activeCoinsCount={activeCoinsCount}
        isLoading={isInitialLoading}
      />

      <AnalyticsCharts
        signals={signals}
        stats={stats}
        isLoading={isInitialLoading}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {[
          {
            href: "/signals",
            Icon: Zap,
            title: "4-Pillar Signals Grid",
            badge: authRole
              ? `${signals.length + spotSignals.length} active`
              : "VIP",
            desc: "Instant navigation powered by the live WebSocket stream",
          },
          {
            href: "/walls",
            Icon: Shield,
            title: "Live Bid Walls Radar",
            badge: authRole ? `${walls.length} live` : "VIP",
            desc: "Real-time L2 whale clusters & order book depth imbalance",
          },
        ].map(({ href, Icon, title, badge, desc }) => (
          <Link
            key={href}
            href={href}
            className="group card card-hover flex items-center justify-between gap-3 px-4 py-3.5 hover:-translate-y-0.5"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-400">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-sm font-semibold text-ink">{title}</h3>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                      authRole
                        ? "bg-panel-3 text-ink-muted"
                        : "bg-amber-400/10 text-amber-300"
                    }`}
                  >
                    {badge}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-muted">{desc}</p>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-subtle transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" />
          </Link>
        ))}
      </div>
    </main>
  );
}
