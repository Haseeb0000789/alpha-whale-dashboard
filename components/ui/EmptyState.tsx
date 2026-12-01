// components/ui/EmptyState.tsx
"use client";

import React from "react";
import { Inbox, Loader2, type LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  /** Smaller padding for use inside charts / table cells */
  compact?: boolean;
  /** Render without its own border/background (when already inside a card) */
  bare?: boolean;
  /** The scanner is live but has found nothing yet: show a radar sweep */
  live?: boolean;
  className?: string;
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  compact = false,
  bare = false,
  live = false,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex animate-fade-in flex-col items-center justify-center text-center ${
        compact ? "px-4 py-8" : "px-6 py-14"
      } ${bare ? "" : "rounded-xl border border-dashed border-edge bg-panel/60"} ${className}`}
    >
      <div className="mb-4">
        {live ? <RadarSweep /> : (
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-edge bg-panel-2 text-ink-muted">
            <Icon className="h-[18px] w-[18px]" />
          </div>
        )}
      </div>
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
          {description}
        </p>
      )}
      {action && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {action}
        </div>
      )}
    </div>
  );
}

/**
 * A small radar: two range rings, a centre blip and a sweep that turns
 * once every 2.4s. It says "the scan is running" — state, not decoration —
 * and stops under prefers-reduced-motion (see globals.css).
 */
function RadarSweep() {
  return (
    <div
      aria-hidden
      className="relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border border-edge bg-panel-2"
    >
      <span
        className="absolute inset-0 animate-radar rounded-full"
        style={{
          background:
            "conic-gradient(from 0deg, transparent 0deg, transparent 280deg, rgb(14 203 129 / 0.32) 360deg)",
        }}
      />
      <span className="absolute inset-[22%] rounded-full border border-edge-strong/50" />
      <span className="absolute inset-[42%] rounded-full border border-edge-strong/40" />
      <span className="relative h-1.5 w-1.5 rounded-full bg-emerald-400" />
    </div>
  );
}

export function LoadingState({
  label = "Loading data…",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 text-center ${className}`}
    >
      <Loader2 className="h-5 w-5 animate-spin text-ink-subtle" />
      <span className="text-[11px] font-medium text-ink-muted">{label}</span>
    </div>
  );
}

/** Shared button styles for empty-state actions */
export const ghostButtonClass =
  "inline-flex items-center gap-1.5 rounded-lg border border-edge bg-panel-2 px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-edge-strong hover:bg-panel-3";
