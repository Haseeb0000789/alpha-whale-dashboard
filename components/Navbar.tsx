// components/Navbar.tsx
"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useDashboardSocket } from "@/context/DashboardSocketContext";
import {
  Activity,
  LayoutDashboard,
  Zap,
  Shield,
  Settings,
  Menu,
  X,
  Lock,
  KeyRound,
  LogOut,
} from "lucide-react";

const NAV_LINKS = [
  { name: "Dashboard", href: "/", icon: LayoutDashboard },
  { name: "Signals", href: "/signals", icon: Zap },
  { name: "Live Walls", href: "/walls", icon: Shield },
];

function NavbarContent() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isConnected, authRole, logoutAccess, triggerRefresh } =
    useDashboardSocket();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname?.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-edge bg-canvas/85 backdrop-blur-xl supports-[backdrop-filter]:bg-canvas/70">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex h-full items-center gap-8">
          {/* Brand Identity */}
          <Link
            href="/"
            className="group flex items-center gap-2.5 rounded-md focus:outline-none"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400/20 to-cyan-400/10 ring-1 ring-inset ring-emerald-400/30">
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink">
                Alpha Terminal
              </span>
              <span className="hidden rounded bg-panel-2 px-1 py-px font-mono text-[9px] font-medium text-ink-subtle sm:inline">
                v5.0
              </span>
            </div>
          </Link>

          {/* Desktop Links — underline indicator */}
          <nav className="hidden h-full items-stretch gap-1 md:flex">
            {NAV_LINKS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              const isVipLocked = !authRole && item.href !== "/";
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`group relative flex items-center gap-1.5 px-3 text-[13px] font-medium transition-colors ${
                    active ? "text-ink" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 transition-colors ${
                      active
                        ? "text-emerald-400"
                        : "text-ink-subtle group-hover:text-ink-muted"
                    }`}
                  />
                  <span>{item.name}</span>
                  {isVipLocked && (
                    <Lock className="h-2.5 w-2.5 text-amber-400/80" />
                  )}
                  {active && (
                    <motion.span
                      layoutId="navbarUnderline"
                      transition={{ type: "spring", stiffness: 480, damping: 38 }}
                      className="absolute inset-x-3 -bottom-px h-[2px] rounded-full bg-emerald-400"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={triggerRefresh}
            title="Click to force instant WebSocket sync"
            className="hidden items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:bg-panel-2 hover:text-ink lg:flex"
          >
            <span className="relative flex h-2 w-2">
              {isConnected && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  isConnected ? "bg-emerald-400" : "animate-pulse bg-amber-400"
                }`}
              />
            </span>
            <span>{isConnected ? "Live" : "Syncing"}</span>
          </button>

          <span className="mx-1 hidden h-5 w-px bg-edge lg:block" />

          {authRole ? (
            <button
              onClick={logoutAccess}
              title="Click to lock / logout VIP & Admin session"
              className={`group flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                authRole === "admin"
                  ? "bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                  : "bg-amber-500/10 text-amber-300 hover:bg-amber-500/15"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {authRole === "admin" ? "Admin" : "VIP"}
              </span>
              <LogOut className="h-3 w-3 opacity-60 transition-opacity group-hover:opacity-100" />
            </button>
          ) : (
            <Link
              href="/signals"
              className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/15"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Unlock VIP</span>
            </Link>
          )}

          <Link
            href="/settings"
            onClick={() => setMobileMenuOpen(false)}
            title="Control Center"
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
              pathname === "/settings"
                ? "bg-panel-3 text-ink"
                : "text-ink-muted hover:bg-panel-2 hover:text-ink"
            }`}
          >
            <Settings className="h-4 w-4" />
            <span className="hidden sm:inline">Control Center</span>
          </Link>

          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-panel-2 hover:text-ink md:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            className="overflow-hidden border-t border-edge bg-canvas md:hidden"
          >
            <div className="flex flex-col gap-0.5 px-3 pb-3 pt-2">
              {NAV_LINKS.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                const isVipLocked = !authRole && item.href !== "/";
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-panel-2 text-ink"
                        : "text-ink-muted hover:bg-panel hover:text-ink"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 ${
                          active ? "text-emerald-400" : "text-ink-subtle"
                        }`}
                      />
                      <span>{item.name}</span>
                    </div>
                    {isVipLocked ? (
                      <Lock className="h-3.5 w-3.5 text-amber-400" />
                    ) : active ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    ) : null}
                  </Link>
                );
              })}

              <button
                onClick={() => {
                  triggerRefresh();
                  setMobileMenuOpen(false);
                }}
                className="mt-1 flex items-center justify-between rounded-lg border border-edge px-3 py-2.5 text-xs font-medium text-ink-muted"
              >
                <span>WebSocket stream</span>
                <span className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isConnected ? "bg-emerald-400" : "animate-pulse bg-amber-400"
                    }`}
                  />
                  <span className={isConnected ? "text-emerald-400" : "text-amber-400"}>
                    {isConnected ? "Live" : "Syncing"}
                  </span>
                </span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export default function Navbar() {
  return (
    <Suspense
      fallback={
        <div className="sticky top-0 z-40 h-14 w-full border-b border-edge bg-canvas/85" />
      }
    >
      <NavbarContent />
    </Suspense>
  );
}
