// components/ui/Toast.tsx
"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  AlertTriangle,
  CircleX,
  Info,
  X,
  type LucideIcon,
} from "lucide-react";

export type ToastVariant = "success" | "error" | "warning" | "info";

interface ToastOptions {
  variant?: ToastVariant;
  title?: string;
  durationMs?: number;
}

interface ToastItem {
  id: number;
  message: string;
  title?: string;
  variant: ToastVariant;
  durationMs: number;
}

interface ToastContextValue {
  toast: (message: string, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<
  ToastVariant,
  { Icon: LucideIcon; icon: string; bar: string; title: string }
> = {
  success: {
    Icon: CheckCircle2,
    icon: "text-emerald-400",
    bar: "bg-emerald-400",
    title: "Success",
  },
  error: {
    Icon: CircleX,
    icon: "text-rose-400",
    bar: "bg-rose-400",
    title: "Error",
  },
  warning: {
    Icon: AlertTriangle,
    icon: "text-amber-400",
    bar: "bg-amber-400",
    title: "Heads up",
  },
  info: {
    Icon: Info,
    icon: "text-cyan-400",
    bar: "bg-cyan-400",
    title: "Info",
  },
};

const MAX_VISIBLE = 3;
const EASE_OUT = [0.23, 1, 0.32, 1] as const;

function ToastCard({
  item,
  paused,
  onDismiss,
}: {
  item: ToastItem;
  paused: boolean;
  onDismiss: (id: number) => void;
}) {
  const s = VARIANT_STYLES[item.variant];
  const Icon = s.Icon;
  // Time left on this toast; shrinks only while the timer is running, so
  // hovering or hiding the tab pauses it and it resumes where it left off.
  const remainingRef = useRef(item.durationMs);

  useEffect(() => {
    if (paused) return;
    const startedAt = Date.now();
    const timer = setTimeout(() => onDismiss(item.id), remainingRef.current);
    return () => {
      clearTimeout(timer);
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (Date.now() - startedAt)
      );
    };
  }, [paused, item.id, onDismiss]);

  return (
    <motion.div
      layout="position"
      // Enters from below its own height on a critically damped spring;
      // leaves faster than it arrives (the system is responding, not asking).
      initial={{ opacity: 0, y: "100%" }}
      animate={{ opacity: 1, y: 0 }}
      exit={{
        opacity: 0,
        scale: 0.96,
        transition: { duration: 0.18, ease: EASE_OUT },
      }}
      transition={{ type: "spring", bounce: 0, duration: 0.42 }}
      role="status"
      className="pointer-events-auto relative overflow-hidden rounded-lg border border-edge-strong/70 bg-panel-2"
    >
      <div className="flex items-start gap-3 px-4 py-3">
        <Icon className={`mt-px h-4 w-4 shrink-0 ${s.icon}`} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-ink">{item.title ?? s.title}</p>
          <p className="mt-0.5 break-words text-xs leading-relaxed text-ink-muted">
            {item.message}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          aria-label="Dismiss notification"
          className="-mr-1 -mt-0.5 rounded-md p-1 text-ink-subtle transition hover:bg-panel-3 hover:text-ink"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {/* Time-left bar: a compositor-only scale animation that pauses with the timer */}
      <div
        aria-hidden
        className={`absolute bottom-0 left-0 h-[2px] w-full origin-left animate-toast-progress opacity-50 ${s.bar}`}
        style={{
          animationDuration: `${item.durationMs}ms`,
          animationPlayState: paused ? "paused" : "running",
        }}
      />
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [hovered, setHovered] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const idRef = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const toast = useCallback((message: string, options?: ToastOptions) => {
    idRef.current += 1;
    const item: ToastItem = {
      id: idRef.current,
      message,
      title: options?.title,
      variant: options?.variant ?? "success",
      durationMs: options?.durationMs ?? 4000,
    };
    setItems((prev) => [...prev, item].slice(-MAX_VISIBLE));
  }, []);

  // Pause every toast while the tab is in the background
  useEffect(() => {
    const onVisibility = () => setTabHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);
  const paused = hovered || tabHidden;

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div
        aria-live="polite"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+16px)] z-[120] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[360px]"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <ToastCard
              key={item.id}
              item={item}
              paused={paused}
              onDismiss={dismiss}
            />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

const noopToast: ToastContextValue = { toast: () => {} };

export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? noopToast;
}
