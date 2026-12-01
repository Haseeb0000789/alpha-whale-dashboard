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
  className?: string;
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  compact = false,
  bare = false,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={`flex animate-fade-in flex-col items-center justify-center text-center ${
        compact ? "px-4 py-8" : "px-6 py-14"
      } ${bare ? "" : "rounded-xl border border-dashed border-edge bg-panel/60"} ${className}`}
    >
      <div className="relative mb-3">
        <div className="absolute inset-0 rounded-xl bg-emerald-400/5 blur-md" />
        <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-edge bg-panel-2 text-ink-muted">
          <Icon className="h-[18px] w-[18px]" />
        </div>
      </div>
      <h3 className="text-sm font-semibold tracking-tight text-ink">{title}</h3>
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

export function LoadingState({
  label = "Loading data…",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-2.5 text-center ${className}`}
    >
      <Loader2 className="h-5 w-5 animate-spin text-ink-subtle" />
      <span className="text-[11px] font-medium text-ink-muted">{label}</span>
    </div>
  );
}

/** Shared button styles for empty-state actions */
export const ghostButtonClass =
  "inline-flex items-center gap-1.5 rounded-lg border border-edge bg-panel-2 px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-edge-strong hover:bg-panel-3";
