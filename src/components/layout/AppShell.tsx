"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Calendar,
  GraduationCap,
  Clock,
  User,
  RefreshCw,
  Sun,
  Moon,
  Sparkles,
  Loader2,
  AlertCircle,
  X,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";

export interface AppShellProps {
  children: React.ReactNode;
  title?: string;
  isDemo?: boolean;
  onRefresh?: () => void | Promise<void>;
  isRefreshing?: boolean;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Accueil", icon: Home },
  { href: "/agenda", label: "Agenda", icon: Calendar },
  { href: "/notes", label: "Notes", icon: GraduationCap },
  { href: "/absences", label: "Absences", icon: Clock },
  { href: "/profil", label: "Profil", icon: User },
];

const ROUTE_TITLES: Record<string, string> = {
  "/": "Accueil",
  "/agenda": "Agenda",
  "/notes": "Notes & Moyenne",
  "/absences": "Absences",
  "/profil": "Profil",
};

export function AppShell({
  children,
  title,
  isDemo,
  onRefresh,
  isRefreshing = false,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { toggleTheme } = useTheme();
  const { isDemo: authIsDemo, isAuthenticated, isLoading, refreshAll } = useAuth();
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const isLoginRoute = pathname === "/login";

  useEffect(() => {
    if (!isLoginRoute && !isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isLoginRoute, isLoading, isAuthenticated, router]);

  if (isLoginRoute) {
    return <>{children}</>;
  }

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-page)] text-[var(--text-primary)]">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#26264c] font-display text-sm font-bold text-white shadow-sm">
          ISEN
        </div>
        <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-[#e70021]" />
          <span>Chargement de votre espace...</span>
        </div>
      </div>
    );
  }

  const pageTitle = title ?? ROUTE_TITLES[pathname] ?? "ENT ISEN";
  const effectiveIsDemo = isDemo ?? authIsDemo;
  const effectiveOnRefresh =
    onRefresh ?? (isAuthenticated ? refreshAll : undefined);
  const spinning = isRefreshing || localRefreshing;

  const handleRefresh = async () => {
    if (!effectiveOnRefresh || spinning) return;
    setLocalRefreshing(true);
    setRefreshError(null);
    try {
      await effectiveOnRefresh();
    } catch {
      setRefreshError(
        "Certaines données n'ont pas pu être actualisées. Les autres sections sont à jour."
      );
    } finally {
      setLocalRefreshing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Desktop Sidebar (>= md) */}
      <aside
        aria-label="Navigation principale"
        className="hidden md:fixed md:inset-y-0 md:left-0 md:z-40 md:flex md:w-64 md:flex-col bg-[#26264c] dark:bg-[#14162b] text-white border-r border-white/10"
      >
        <div className="flex h-16 items-center gap-3 px-5 border-b border-white/10">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e70021] font-display text-sm font-bold tracking-tight text-white shadow-sm">
            ISEN
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold leading-tight text-white">
              ENT ISEN
            </p>
            <p className="truncate text-xs text-[#80b8d3]">Méditerranée</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`group relative flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-white/12 text-white"
                    : "text-white/75 hover:bg-white/8 hover:text-white"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#e70021]"
                  />
                )}
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    isActive ? "text-[#80b8d3]" : "text-white/70 group-hover:text-white"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Basculer le thème clair ou sombre"
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/80 transition-colors hover:bg-white/8 hover:text-white cursor-pointer"
          >
            <span className="flex items-center gap-3">
              <Sun className="hidden h-5 w-5 text-[#80b8d3] dark:inline" />
              <Moon className="inline h-5 w-5 text-[#80b8d3] dark:hidden" />
              <span className="dark:hidden">Mode sombre</span>
              <span className="hidden dark:inline">Mode clair</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col md:pl-64">
        {/* Compact Sticky Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur-md md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#26264c] font-display text-xs font-bold text-white md:hidden">
              ISEN
            </div>
            <h1 className="truncate font-display text-lg font-bold tracking-tight text-[var(--text-primary)] md:text-xl">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={!effectiveOnRefresh || spinning}
              aria-label="Actualiser les données"
              title="Actualiser"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)] disabled:opacity-50 cursor-pointer disabled:cursor-default"
            >
              <RefreshCw className={`h-5 w-5 ${spinning ? "animate-spin" : ""}`} />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Basculer le thème"
              title="Changer de thème"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Sun className="hidden h-5 w-5 dark:inline" />
              <Moon className="inline h-5 w-5 dark:hidden" />
            </button>
          </div>
        </header>

        {/* Demo Mode Banner */}
        {effectiveIsDemo && (
          <div
            role="status"
            className="flex items-center justify-center gap-2 border-b border-[#80b8d3]/30 bg-[#26264c] px-4 py-2 text-xs font-medium text-white dark:bg-[#1a1b36]"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#80b8d3]" />
            <span>Mode Démo actif — Données fictives ISEN4</span>
          </div>
        )}

        {/* Partial Refresh Warning Banner */}
        {refreshError && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 border-b border-amber-300/60 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200"
          >
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{refreshError}</span>
            </span>
            <button
              type="button"
              onClick={() => setRefreshError(null)}
              aria-label="Fermer l'alerte d'actualisation"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-amber-200/50 dark:hover:bg-amber-800/40 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Page Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 md:px-6 md:py-6 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (< md) */}
      <nav
        aria-label="Navigation mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md md:hidden pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex min-h-[56px] min-w-[44px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition-colors ${
                  isActive
                    ? "text-[#e70021] dark:text-[#ff3b52]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded-b-full bg-[#e70021] dark:bg-[#ff3b52]"
                  />
                )}
                <Icon className="h-5 w-5 shrink-0" />
                <span className="truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
