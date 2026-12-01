// components/Skeletons.tsx
"use client";

import React from "react";

export function SignalTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, idx) => (
        <tr
          key={idx}
          className="animate-pulse border-b border-edge/60"
        >
          {/* Symbol & Timestamp */}
          <td className="py-4 pl-6 pr-3">
            <div className="space-y-2">
              <div className="h-4 w-16 rounded-md bg-panel-3" />
              <div className="h-2.5 w-12 rounded bg-panel-3" />
            </div>
          </td>

          {/* Pattern & SMC Badges */}
          <td className="px-3 py-4">
            <div className="space-y-2">
              <div className="h-3.5 w-28 rounded-md bg-panel-3" />
              <div className="flex items-center gap-1.5">
                <div className="h-4 w-12 rounded bg-panel-3" />
                <div className="h-4 w-10 rounded bg-panel-3/60" />
                <div className="h-4 w-10 rounded bg-panel-3/60" />
              </div>
            </div>
          </td>

          {/* Timeframe Badge */}
          <td className="px-3 py-4">
            <div className="h-6 w-10 rounded-lg bg-panel-3" />
          </td>

          {/* 4-Pillar Score Progress Bar */}
          <td className="px-3 py-4">
            <div className="w-32 space-y-2">
              <div className="flex justify-between">
                <div className="h-3.5 w-12 rounded bg-panel-3" />
                <div className="h-3 w-8 rounded bg-panel-3/60" />
              </div>
              <div className="h-2 w-full rounded-full bg-panel-3" />
            </div>
          </td>

          {/* Entry Zone */}
          <td className="px-3 py-4">
            <div className="h-4 w-24 rounded bg-panel-3" />
          </td>

          {/* Stop Loss */}
          <td className="px-3 py-4">
            <div className="h-4 w-16 rounded bg-panel-3/60" />
          </td>

          {/* TP1 */}
          <td className="px-3 py-4">
            <div className="h-4 w-16 rounded bg-panel-3/60" />
          </td>

          {/* Status Pill */}
          <td className="px-3 py-4">
            <div className="h-6 w-24 rounded-full bg-panel-3" />
          </td>

          {/* Action Buttons */}
          <td className="py-4 pl-2 pr-6 text-right">
            <div className="flex items-center justify-end gap-2">
              <div className="h-7 w-7 rounded-lg bg-panel-3/60" />
              <div className="h-7 w-20 rounded-lg bg-panel-3" />
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

export function WallCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="card animate-pulse p-3.5"
          style={{ animationDelay: `${idx * 80}ms` }}
        >
          {/* Top Row: Dot, Symbol, Badge | USD value */}
          <div className="flex items-start justify-between border-b border-edge/70 pb-2.5">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-panel-3" />
                <div className="h-4 w-24 rounded bg-panel-3" />
                <div className="h-4 w-10 rounded bg-panel-3/70" />
              </div>
              <div className="h-3 w-20 rounded bg-panel-3/60" />
            </div>
            <div className="space-y-2 text-right">
              <div className="ml-auto h-4 w-20 rounded bg-panel-3" />
              <div className="ml-auto h-3 w-14 rounded bg-panel-3/60" />
            </div>
          </div>

          {/* Exchange rows */}
          <div className="my-2.5 space-y-1">
            <div className="h-7 w-full rounded-md bg-canvas/50" />
            <div className="h-7 w-full rounded-md bg-canvas/40" />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between">
            <div className="h-3 w-32 rounded bg-panel-3/60" />
            <div className="h-4 w-14 rounded bg-panel-3/60" />
          </div>
        </div>
      ))}
    </>
  );
}
