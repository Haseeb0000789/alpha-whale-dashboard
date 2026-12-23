// components/TradingChart.tsx
"use client";

import React, { useEffect, useRef, useMemo } from "react";
import {
  createChart,
  ColorType,
  CrosshairMode,
  LineStyle,
  IChartApi,
  ISeriesApi,
  IPriceLine,
  UTCTimestamp,
  CandlestickSeries,
} from "lightweight-charts";
import { OHLCCandle, formatCryptoPrice } from "@/types/types";
import { CandlestickChart } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";

interface TradingChartProps {
  symbol: string;
  timeframe?: string;
  entryPrice: number;
  stopLoss: number;
  tp1Price: number;
  tp2Price: number;
  candles?: OHLCCandle[];
  height?: number;
}

export default function TradingChart({
  symbol,
  timeframe = "1h",
  entryPrice,
  stopLoss,
  tp1Price,
  tp2Price,
  candles,
  height = 260,
}: TradingChartProps) {
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartInstanceRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const fittedKeyRef = useRef<string>("");
  const levelsRef = useRef({ entryPrice, stopLoss, tp1Price, tp2Price });
  // Price used only to pick decimal precision: the real entry if there is
  // one, otherwise the latest real candle close.
  const lastClose = candles && candles.length > 0 ? candles[candles.length - 1].close : 0;
  const precisionRef = entryPrice > 0 ? entryPrice : lastClose;
  const precisionRefRef = useRef(precisionRef);

  // No synthetic OHLC generation: only real candles from the API are ever
  // charted. When fewer than 6 bars have arrived, hasRealData stays false
  // and the component renders a "No Chart Data Available" placeholder
  // instead of fabricating a breakout shape.
  const hasRealData = Boolean(candles && candles.length > 5);
  const chartData = useMemo(
    () => (hasRealData ? (candles as OHLCCandle[]) : []),
    [hasRealData, candles]
  );

  // 1. Initialize Chart Instance Once per Symbol/Height/Data-availability
  // (never tear down canvas on live price ticks). The container ref is
  // only mounted in the JSX when hasRealData is true, so this effect is a
  // no-op (bails on `!container`) until real candles exist.
  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;

    // Clear any leftover canvas elements to prevent duplicate rendering
    container.innerHTML = "";
    fittedKeyRef.current = "";

    const initEntry = precisionRefRef.current;
    const precision =
      initEntry < 0.01 ? 6 : initEntry < 1 ? 5 : initEntry < 100 ? 4 : 2;
    const minMove = Number((1 / Math.pow(10, precision)).toFixed(precision));

    const chart = createChart(container, {
      width: container.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "#181A20" },
        textColor: "#848E9C",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(43, 49, 57, 0.45)" },
        horzLines: { color: "rgba(43, 49, 57, 0.45)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "#474D57",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#2B3139",
        },
        horzLine: {
          color: "#474D57",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#2B3139",
        },
      },
      rightPriceScale: {
        borderColor: "#2B3139",
        scaleMargins: { top: 0.15, bottom: 0.15 },
      },
      timeScale: {
        borderColor: "#2B3139",
        timeVisible: true,
        secondsVisible: false,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#0ECB81",
      downColor: "#F6465D",
      borderUpColor: "#0ECB81",
      borderDownColor: "#F6465D",
      wickUpColor: "#0ECB81",
      wickDownColor: "#F6465D",
      lastValueVisible: false,
      priceLineVisible: false,
      priceFormat: {
        type: "price",
        precision,
        minMove,
      },
      // Force chart Y-axis to always include live SL, Entry, TP1, and TP2 lines via ref
      autoscaleInfoProvider: (
        original: () => {
          priceRange: { minValue: number; maxValue: number } | null;
        } | null
      ) => {
        const res = original();
        if (res !== null && res.priceRange !== null) {
          const lv = levelsRef.current;
          const prices = [
            lv.entryPrice,
            lv.stopLoss,
            lv.tp1Price,
            lv.tp2Price,
          ].filter((p) => p > 0);
          if (prices.length > 0) {
            const minLine = Math.min(...prices);
            const maxLine = Math.max(...prices);
            const pad = (maxLine - minLine) * 0.08;
            return {
              priceRange: {
                minValue: Math.min(res.priceRange.minValue, minLine - pad),
                maxValue: Math.max(res.priceRange.maxValue, maxLine + pad),
              },
            };
          }
        }
        return res;
      },
    });

    chartInstanceRef.current = chart;
    seriesRef.current = candleSeries;

    const resizeObserver = new ResizeObserver((entries) => {
      if (!entries.length || !chartInstanceRef.current) return;
      const { width } = entries[0].contentRect;
      chartInstanceRef.current.applyOptions({ width });
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      priceLinesRef.current = [];
      seriesRef.current = null;
      chartInstanceRef.current = null;
      chart.remove();
    };
  }, [height, symbol, hasRealData]);

  // 2. Update Candles & Single Clean Set of Price Lines Without Duplicating
  useEffect(() => {
    levelsRef.current = { entryPrice, stopLoss, tp1Price, tp2Price };
    precisionRefRef.current = precisionRef;
    const series = seriesRef.current;
    const chart = chartInstanceRef.current;
    if (!series || !chart) return;

    const precision =
      precisionRef < 0.01 ? 6 : precisionRef < 1 ? 5 : precisionRef < 100 ? 4 : 2;
    const minMove = Number((1 / Math.pow(10, precision)).toFixed(precision));
    series.applyOptions({
      priceFormat: { type: "price", precision, minMove },
    });

    series.setData(
      chartData.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    // Remove all existing price lines first so they NEVER stack up 3x!
    for (const oldLine of priceLinesRef.current) {
      try {
        series.removePriceLine(oldLine);
      } catch {
        // Ignore if already removed
      }
    }
    priceLinesRef.current = [];

    if (tp2Price > 0) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: tp2Price,
          color: "#2dd4bf",
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "TP2",
        })
      );
    }

    if (tp1Price > 0) {
      const hasPlan = stopLoss > 0 && entryPrice > stopLoss;
      const rMultiple = (tp1Price - entryPrice) / (entryPrice - stopLoss);
      priceLinesRef.current.push(
        series.createPriceLine({
          price: tp1Price,
          color: "#10b981",
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: hasPlan ? `TP1 (${Number(rMultiple.toFixed(2))}R)` : "TP1",
        })
      );
    }

    if (entryPrice > 0) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: entryPrice,
          color: "#06b6d4",
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: "ENTRY",
        })
      );
    }

    if (stopLoss > 0) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: stopLoss,
          color: "#f43f5e",
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: "SL",
        })
      );
    }

    const fitKey = `${symbol}:${timeframe}`;
    if (fittedKeyRef.current !== fitKey) {
      fittedKeyRef.current = fitKey;
      chart.timeScale().fitContent();
    }
  }, [chartData, symbol, timeframe, entryPrice, stopLoss, tp1Price, tp2Price, precisionRef]);

  const levelChip =
    "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-medium";

  return (
    <div className="card p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-400/10 text-cyan-400">
            <CandlestickChart className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold tracking-tight text-ink">
              {symbol.trim().toUpperCase()}
              <span className="text-ink-subtle">/USDT</span>
            </h3>
            <p className="text-[11px] text-ink-muted">
              {timeframe.toUpperCase()} · Live structure
            </p>
          </div>
        </div>

        <div className="-mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:w-auto sm:px-0">
          <div className="flex w-max items-center gap-1">
            <span className={`${levelChip} bg-cyan-400/10 text-cyan-300`}>
              Entry ${formatCryptoPrice(entryPrice)}
            </span>
            <span className={`${levelChip} bg-rose-400/10 text-rose-400`}>
              SL ${formatCryptoPrice(stopLoss)}
            </span>
            <span className={`${levelChip} bg-emerald-400/10 text-emerald-400`}>
              TP1 ${formatCryptoPrice(tp1Price)}
            </span>
            <span className={`${levelChip} bg-teal-400/10 text-teal-300`}>
              TP2 ${formatCryptoPrice(tp2Price)}
            </span>
          </div>
        </div>
      </div>

      {hasRealData ? (
        <div ref={chartContainerRef} className="w-full overflow-hidden rounded-lg" />
      ) : (
        <div
          className="flex items-center justify-center rounded-lg border border-dashed border-edge bg-canvas/40"
          style={{ height }}
        >
          <EmptyState
            bare
            compact
            icon={CandlestickChart}
            title="No Chart Data Available"
            description="Waiting for live OHLC candles from the API."
          />
        </div>
      )}
    </div>
  );
}
