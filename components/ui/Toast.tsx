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

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const idRef = useRef(0);

  const dismiss = useCallback((id: number) => {
    const t = timersRef.current.get(id);
    if (t) clearTimeout(t);
    timersRef.current.delete(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, options?: ToastOptions) => {
      idRef.current += 1;
      const id = idRef.current;
      const item: ToastItem = {
        id,
        message,
        title: options?.title,
        variant: options?.variant ?? "success",
        durationMs: options?.durationMs ?? 3500,
      };
      setItems((prev) => [...prev, item].slice(-MAX_VISIBLE));
      timersRef.current.set(
        id,
        setTimeout(() => dismiss(id), item.durationMs)
      );
    },
    [dismiss]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+16px)] z-[120] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-5 sm:w-[360px]"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const s = VARIANT_STYLES[item.variant];
            const Icon = s.Icon;
            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                role="status"
                className="pointer-events-auto relative overflow-hidden rounded-lg border border-edge bg-panel-2/95 shadow-md backdrop-blur-md"
              >
                <div className="flex items-start gap-2.5 px-3.5 py-3">
                  <Icon className={`mt-px h-4 w-4 shrink-0 ${s.icon}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-ink">
                      {item.title ?? s.title}
                    </p>
                    <p className="mt-0.5 break-words text-xs leading-relaxed text-ink-muted">
                      {item.message}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => dismiss(item.id)}
                    aria-label="Dismiss notification"
                    className="-mr-1 -mt-0.5 rounded-md p-1 text-ink-subtle transition-colors hover:bg-panel-3 hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <motion.div
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: item.durationMs / 1000, ease: "linear" }}
                  className={`absolute bottom-0 left-0 h-[2px] w-full origin-left opacity-60 ${s.bar}`}
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

const noopToast: ToastContextValue = { toast: () => {} };

export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? noopToast;
}
