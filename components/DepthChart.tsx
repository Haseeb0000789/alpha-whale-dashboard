// components/DepthChart.tsx
"use client";

import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { DepthPoint, formatCryptoPrice } from "@/types/types";
import { Layers, ShieldCheck, Scale, AlertTriangle } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

interface DepthChartProps {
  symbol: string;
  midPrice: number;
  wallPrice?: number | null;
  wallUsd?: number | null;
  depthData?: DepthPoint[];
  bidAskRatio?: number | null;
  height?: number;
  /** Optional element rendered at the right of the header (e.g. close button) */
  headerRight?: React.ReactNode;
}

// Fallback L2 Order Book cumulative depth curve when live API book hasn't arrived yet
function buildOrderBookDepth(
  midPrice: number,
  wallPrice?: number | null,
  wallUsd?: number | null
): { points: DepthPoint[]; computedRatio: number } {
  const ref = midPrice > 0 ? midPrice : 0.05;
  const activeWallUsd = wallUsd && wallUsd > 0 ? wallUsd : 15000;
  const points: DepthPoint[] = [];

  let cumBid = 0;
  const bidSteps: { price: number; usd: number }[] = [];
  for (let i = 1; i <= 10; i++) {
    const p = ref * (1 - i * 0.0035);
    const isWhaleLevel =
      (wallPrice && Math.abs(p - wallPrice) / ref < 0.004) || (!wallPrice && i === 3);
    const stepUsd = isWhaleLevel ? activeWallUsd : 3200 + i * 1600;
    cumBid += stepUsd;
    bidSteps.push({ price: p, usd: Math.round(cumBid) });
  }

  for (let i = bidSteps.length - 1; i >= 0; i--) {
    points.push({
      price: bidSteps[i].price,
      priceLabel: `$${formatCryptoPrice(bidSteps[i].price)}`,
      bidsUsd: bidSteps[i].usd,
      asksUsd: null,
    });
  }

  points.push({
    price: ref,
    priceLabel: `$${formatCryptoPrice(ref)}`,
    bidsUsd: 2500,
    asksUsd: 2400,
  });

  let cumAsk = 2400;
  for (let i = 1; i <= 10; i++) {
    const p = ref * (1 + i * 0.0035);
    const stepUsd = 2600 + i * 1450;
    cumAsk += stepUsd;
    points.push({
      price: p,
      priceLabel: `$${formatCryptoPrice(p)}`,
      bidsUsd: null,
      asksUsd: Math.round(cumAsk),
    });
  }

  const ratio = cumAsk > 0 ? Number((cumBid / cumAsk).toFixed(2)) : 1.0;
  return { points, computedRatio: ratio };
}

export default function DepthChart({
  symbol,
  midPrice,
  wallPrice,
  wallUsd,
  depthData,
  bidAskRatio: externalBidAskRatio,
  height = 210,
  headerRight,
}: DepthChartProps) {
  const cleanSym = (symbol || "").trim().toUpperCase();

  const { points, computedRatio } = useMemo(() => {
    if (!cleanSym) {
      return { points: [], computedRatio: 1.0 };
    }

    if (depthData && depthData.length > 0) {
      let maxBid = 0;
      let maxAsk = 0;
      const normalized: DepthPoint[] = depthData.map((pt) => {
        const bVal =
          pt.bidsUsd !== undefined
            ? pt.bidsUsd
            : pt.bid_usd && pt.bid_usd > 0
            ? pt.bid_usd
            : null;
        const aVal =
          pt.asksUsd !== undefined
            ? pt.asksUsd
            : pt.ask_usd && pt.ask_usd > 0
            ? pt.ask_usd
            : null;
        if (typeof bVal === "number" && bVal > maxBid) maxBid = bVal;
        if (typeof aVal === "number" && aVal > maxAsk) maxAsk = aVal;

        return {
          price: pt.price,
          priceLabel: pt.priceLabel || `$${formatCryptoPrice(pt.price)}`,
          bidsUsd: bVal,
          asksUsd: aVal,
        };
      });

      const derivedRatio =
        typeof externalBidAskRatio === "number" && externalBidAskRatio > 0
          ? Number(externalBidAskRatio.toFixed(2))
          : maxAsk > 0
          ? Number((maxBid / maxAsk).toFixed(2))
          : 1.0;

      return { points: normalized, computedRatio: derivedRatio };
    }

    const fallback = buildOrderBookDepth(midPrice, wallPrice, wallUsd);
    return {
      points: fallback.points,
      computedRatio:
        typeof externalBidAskRatio === "number" && externalBidAskRatio > 0
          ? Number(externalBidAskRatio.toFixed(2))
          : fallback.computedRatio,
    };
  }, [cleanSym, depthData, externalBidAskRatio, midPrice, wallPrice, wallUsd]);

  if (!cleanSym) {
    return (
      <div className="card flex items-center justify-center" style={{ minHeight: height + 65 }}>
        <EmptyState
          bare
          compact
          icon={Layers}
          title="No Active Whale Wall Selected"
          description="Adjust filters or wait for the scanner to detect a live L2 bid cluster."
        />
      </div>
    );
  }

  const regimeBadge =
    computedRatio >= 1.3
      ? {
          label: `${computedRatio.toFixed(2)}x Bid/Ask`,
          sub: "Ask vacuum",
          cls: "bg-emerald-400/10 text-emerald-400",
          Icon: ShieldCheck,
        }
      : computedRatio >= 0.95
      ? {
          label: `${computedRatio.toFixed(2)}x Bid/Ask`,
          sub: "Balanced book",
          cls: "bg-cyan-400/10 text-cyan-300",
          Icon: Scale,
        }
      : {
          label: `${computedRatio.toFixed(2)}x Bid/Ask`,
          sub: "Overhead supply",
          cls: "bg-amber-400/10 text-amber-300",
          Icon: AlertTriangle,
        };

  const BadgeIcon = regimeBadge.Icon;
  const gradId = `depth-${cleanSym.replace(/[^A-Z0-9]/g, "")}`;

  return (
    <div className="card p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-emerald-400">
            <Layers className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold tracking-tight text-ink">
              {cleanSym} Order Book Depth
              <span className="ml-1.5 font-mono text-[11px] font-normal text-ink-subtle">
                ±3.5%
              </span>
            </h3>
            <div className="mt-0.5 flex items-center gap-3 text-[11px] text-ink-muted">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-emerald-400" /> Bids
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-rose-400" /> Asks
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] font-medium ${regimeBadge.cls}`}
          >
            <BadgeIcon className="h-3.5 w-3.5" />
            {regimeBadge.label}
            <span className="hidden font-sans opacity-70 sm:inline">
              · {regimeBadge.sub}
            </span>
          </span>
          {headerRight}
        </div>
      </div>

      <div style={{ height }} className="w-full">
        {points.length === 0 ? (
          <EmptyState
            bare
            compact
            icon={Layers}
            title="No Data Available"
            description="Order book depth will appear once the L2 snapshot arrives."
            className="h-full"
          />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 6, left: -14, bottom: 0 }}>
              <defs>
                <linearGradient id={`${gradId}-bid`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0ECB81" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#0ECB81" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={`${gradId}-ask`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F6465D" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#F6465D" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#2B3139" strokeOpacity={0.5} vertical={false} />
              <XAxis
                dataKey="priceLabel"
                tick={{ fill: "#5E6673", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                minTickGap={28}
                dy={4}
              />
              <YAxis
                tick={{ fill: "#5E6673", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(val) =>
                  val >= 1000 ? `$${(val / 1000).toFixed(0)}k` : `$${val}`
                }
              />
              <Tooltip
                cursor={{ stroke: "#474D57", strokeWidth: 1, strokeDasharray: "3 3" }}
                contentStyle={{
                  backgroundColor: "#1E2329",
                  border: "1px solid #2B3139",
                  borderRadius: "8px",
                  fontSize: "11px",
                  padding: "6px 10px",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.35)",
                }}
                labelStyle={{ color: "#848E9C", marginBottom: 2 }}
                itemStyle={{ padding: 0 }}
                formatter={(value: unknown, name: unknown) => [
                  `$${Number(value ?? 0).toLocaleString()}`,
                  name === "bidsUsd"
                    ? "Cumulative Bids (Buy Wall)"
                    : "Cumulative Asks (Sell Wall)",
                ]}
              />
              <Area
                type="stepAfter"
                dataKey="bidsUsd"
                stroke="#0ECB81"
                strokeWidth={1.75}
                fill={`url(#${gradId}-bid)`}
                connectNulls={false}
                isAnimationActive={false}
              />
              <Area
                type="stepBefore"
                dataKey="asksUsd"
                stroke="#F6465D"
                strokeWidth={1.75}
                fill={`url(#${gradId}-ask)`}
                connectNulls={false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
