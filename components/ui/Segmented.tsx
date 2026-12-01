// components/ui/Segmented.tsx
"use client";

import React from "react";
import { motion, MotionConfig } from "framer-motion";

/**
 * The active background of a segmented control. Render it inside the
 * active option only; options sharing an `id` slide one shared pill
 * between them. Critically damped spring (no bounce): a tab switch has
 * no momentum behind it, so overshoot would read as wobble.
 */
export function SegmentPill({ id }: { id: string }) {
  return (
    <motion.span
      layoutId={id}
      aria-hidden
      className="absolute inset-0 rounded-md bg-panel-3 shadow-sm"
      transition={{ type: "spring", bounce: 0, duration: 0.32 }}
    />
  );
}

/** Classes for one option of a segmented control. Content needs `relative`. */
export function segmentClass(
  active: boolean,
  size: "md" | "sm" = "sm"
): string {
  const pad =
    size === "md"
      ? "gap-1.5 px-3 py-1.5 text-xs"
      : "gap-1 px-2.5 py-1 text-[11px]";
  return `seg relative flex shrink-0 items-center justify-center rounded-md font-medium transition ${pad} ${
    active ? "text-ink" : "text-ink-muted hover:text-ink"
  }`;
}

/** Honour the OS reduced-motion setting for every Framer animation. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
