"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  Calendar,
  GraduationCap,
  Clock,
  User,
  Sun,
  Moon,
  Search,
  AlertCircle,
  WifiOff,
  X,
  MessageSquarePlus,
  BookMarked,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BrandLogo, EntMark, UserAvatar } from "@/components/ui/BrandLogo";
import type { FeedbackKind } from "@/components/layout/SuggestionModal";
import {
  CACHE_TTL,
  fetchWithSWR,
  getCacheKey,
  getCachedEntry,
  isenApi,
  useCacheVersion,
} from "@/lib/isen-api";
import { DEMO_NOTATIONS, DEMO_PERSONAL_INFORMATIONS } from "@/lib/demo-data";
import { autoDetectCursus } from "@/lib/grades-engine";
import { useSavedCursus } from "@/lib/cursus-storage";
import type { Notation, PersonalInformations } from "@/types/isen";

const GlobalSearchModal = dynamic(
  () =>
    import("@/components/layout/GlobalSearchModal").then(
      (m) => m.GlobalSearchModal
    ),
  { ssr: false }
);

const SuggestionModal = dynamic(
  () =>
    import("@/components/layout/SuggestionModal").then(
      (m) => m.SuggestionModal
    ),
  { ssr: false }
);

export interface ShellContextValue {
  openSearch: () => void;
  openSuggestions: (kind?: FeedbackKind) => void;
  triggerRefresh: () => Promise<void>;
  isRefreshing: boolean;
  isOnline: boolean;
  lastSyncLabel: string;
  profilePhoto: string | null;
}

const ShellContext = createContext<ShellContextValue>({
  openSearch: () => {},
  openSuggestions: () => {},
  triggerRefresh: async () => {},
  isRefreshing: false,
  isOnline: true,
  lastSyncLabel: "Synchronisé",
  profilePhoto: null,
});

export function useShellActions(): ShellContextValue {
  return useContext(ShellContext);
}

export interface AppShellProps {
  children: React.ReactNode;
  title?: string;
  isDemo?: boolean;
  onRefresh?: () => void | Promise<void>;
  isRefreshing?: boolean;
  fullBleedDesktop?: boolean;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
    "aria-hidden"?: boolean | "true" | "false";
  }>;
}

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot(): boolean {
  return navigator.onLine;
}

function getOnlineServerSnapshot(): boolean {
  return true;
}

const MOBILE_NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Accueil", icon: Home },
  { href: "/agenda", label: "Agenda", icon: Calendar },
  { href: "/notes", label: "Notes", icon: GraduationCap },
  { href: "/absences", label: "Absences", icon: Clock },
  { href: "/profil", label: "Profil", icon: User },
];

const DESKTOP_NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Accueil", icon: Home },
  { href: "/agenda", label: "Agenda", icon: Calendar },
  { href: "/notes", label: "Notes", icon: GraduationCap },
  { href: "/annales", label: "Annales", icon: BookMarked },
  { href: "/absences", label: "Absences", icon: Clock },
  { href: "/profil", label: "Profil", icon: User },
];

function formatRelativeSync(timestamps: Record<string, number>): string {
  const vals = Object.values(timestamps).filter((n) => n > 0);
  if (vals.length === 0) return "Synchroniser";
  const latest = Math.max(...vals);
  const diffMin = Math.max(0, Math.floor((Date.now() - latest) / 60_000));
  if (diffMin < 1) return "Synchronisé à l'instant";
  if (diffMin < 60) return `Synchronisé il y a ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  return `Synchronisé il y a ${diffH} h`;
}

export function AppShell({
  children,
  isDemo,
  onRefresh,
  isRefreshing = false,
  fullBleedDesktop = false,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { toggleTheme } = useTheme();
  const {
    token,
    isDemo: authIsDemo,
    isAuthenticated,
    isLoading,
    refreshAll,
    lastUpdated,
  } = useAuth();
  const savedCursus = useSavedCursus();
  const cacheVersion = useCacheVersion();
  const [fetchedPhoto, setFetchedPhoto] = useState<string | null>(null);
  const [suggestionState, setSuggestionState] = useState<{
    open: boolean;
    kind: FeedbackKind;
  }>({ open: false, kind: "suggestion" });

  const openSuggestions = useCallback((kind: FeedbackKind = "suggestion") => {
    setSuggestionState({ open: true, kind });
  }, []);

  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getOnlineServerSnapshot
  );

  const isLoginRoute = pathname === "/login";

  useEffect(() => {
    if (!isLoginRoute && !isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isLoginRoute, isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (isLoginRoute) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isLoginRoute]);

  const effectiveIsDemo = isDemo ?? authIsDemo;
  const effectiveOnRefresh =
    onRefresh ?? (isAuthenticated ? refreshAll : undefined);
  const spinning = isRefreshing || localRefreshing;

  const triggerRefresh = useCallback(async () => {
    if (!effectiveOnRefresh || spinning) return;
    setLocalRefreshing(true);
    setRefreshError(null);
    try {
      await effectiveOnRefresh();
    } catch {
      setRefreshError(
        "Certaines données WebAurion n'ont pas pu être actualisées. Les données en cache restent affichées."
      );
    } finally {
      setLocalRefreshing(false);
    }
  }, [effectiveOnRefresh, spinning]);

  const sidebarIdentity = useMemo(() => {
    void cacheVersion;
    void lastUpdated.personalInfo;
    void lastUpdated.notations;
    if (effectiveIsDemo) {
      const info = DEMO_PERSONAL_INFORMATIONS;
      const cursus = savedCursus ?? autoDetectCursus(DEMO_NOTATIONS);
      return {
        name: `${info.firstName} ${info.name}`.trim(),
        subtitle: cursus
          ? `${cursus.year}, ${cursus.semester}`
          : "Mode Démo",
      };
    }
    const cachedInfo = getCachedEntry<PersonalInformations>(
      getCacheKey("personal_info")
    )?.data;
    const cachedNotations =
      getCachedEntry<Notation[]>(getCacheKey("notations"))?.data ?? [];
    const cursus = savedCursus ?? autoDetectCursus(cachedNotations);
    const fullName = cachedInfo
      ? [cachedInfo.firstName, cachedInfo.name].filter(Boolean).join(" ").trim()
      : "";
    return {
      name: fullName || "Étudiant ISEN",
      subtitle: cursus
        ? `${cursus.year}, ${cursus.semester}`
        : "ISEN Méditerranée",
    };
  }, [
    effectiveIsDemo,
    savedCursus,
    cacheVersion,
    lastUpdated.personalInfo,
    lastUpdated.notations,
  ]);

  // Load student profile photo via SWR only when personal_info isn't already providing it
  useEffect(() => {
    if (isLoading || !isAuthenticated || effectiveIsDemo || !token) return;

    let cancelled = false;
    let timerId: number | null = null;

    const loadPhoto = async () => {
      const cachedInfo = getCachedEntry<PersonalInformations>(
        getCacheKey("personal_info")
      )?.data;
      if (cachedInfo) {
        if (!cancelled) setFetchedPhoto(cachedInfo.photo ?? null);
        return;
      }

      const photoKey = getCacheKey("personal_photo");
      const cachedPhoto = getCachedEntry<string | null>(photoKey);
      if (cachedPhoto && !cancelled) {
        setFetchedPhoto(cachedPhoto.data);
      }

      // On / or /profil, personal_info is already being fetched and includes `photo`;
      // wait briefly so we don't fire a duplicate TeacherPage scrape or duplicate 200 KB in localStorage.
      if (pathname === "/" || pathname === "/profil") {
        await new Promise<void>((resolve) => {
          timerId = window.setTimeout(resolve, 900);
        });
        if (cancelled) return;
        const freshInfo = getCachedEntry<PersonalInformations>(
          getCacheKey("personal_info")
        )?.data;
        if (freshInfo) {
          setFetchedPhoto(freshInfo.photo ?? null);
          return;
        }
      }

      try {
        const res = await fetchWithSWR(
          photoKey,
          CACHE_TTL.PERSONAL_PHOTO,
          () => isenApi.getPersonalPhoto(token),
          {
            onRevalidate: ({ data, changed }) => {
              if (!cancelled && changed) setFetchedPhoto(data);
            },
          }
        );
        if (!cancelled && !cachedPhoto) {
          setFetchedPhoto(res.data);
        }
      } catch {
        // Non-fatal: silhouette avatar fallback remains displayed
      }
    };

    void loadPhoto();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [
    isLoading,
    isAuthenticated,
    effectiveIsDemo,
    token,
    pathname,
    lastUpdated.personalInfo,
  ]);

  const profilePhoto = useMemo(() => {
    void cacheVersion;
    void lastUpdated.personalInfo;
    if (effectiveIsDemo) return DEMO_PERSONAL_INFORMATIONS.photo ?? null;
    const cachedInfo = getCachedEntry<PersonalInformations>(
      getCacheKey("personal_info")
    )?.data;
    if (cachedInfo?.photo) return cachedInfo.photo;
    return fetchedPhoto;
  }, [effectiveIsDemo, fetchedPhoto, cacheVersion, lastUpdated.personalInfo]);

  const lastSyncLabel = useMemo(
    () => formatRelativeSync(lastUpdated),
    [lastUpdated]
  );

  const shellCtx = useMemo<ShellContextValue>(
    () => ({
      openSearch: () => setSearchOpen(true),
      openSuggestions,
      triggerRefresh,
      isRefreshing: spinning,
      isOnline,
      lastSyncLabel,
      profilePhoto,
    }),
    [openSuggestions, triggerRefresh, spinning, isOnline, lastSyncLabel, profilePhoto]
  );

  if (isLoginRoute) {
    return <>{children}</>;
  }

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg-page)] text-[var(--text-primary)] md:bg-[var(--bg-desktop)]">
        <EntMark size={40} />
        <p className="text-sm text-[var(--text-secondary)]">
          Synchronisation avec WebAurion…
        </p>
      </div>
    );
  }

  return (
    <ShellContext.Provider value={shellCtx}>
      <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] md:bg-[var(--bg-desktop)]">
        <a
          href="#main-content"
          className="visually-hidden fixed left-4 top-4 z-[60] rounded-[8px] bg-[var(--tint)] px-4 py-2.5 text-sm font-semibold text-white shadow-lg"
        >
          Aller au contenu principal
        </a>
        {/* Desktop Sidebar (>= md) */}
        <aside
          aria-label="Navigation principale"
          className="hidden md:fixed md:inset-y-0 md:left-0 md:z-40 md:flex md:w-[240px] md:flex-col md:gap-3.5 md:border-r md:border-[var(--border-desktop)] md:bg-[var(--bg-sidebar)] md:px-3 md:py-3.5"
        >
          <Link
            href="/"
            className="block rounded-lg px-1.5 py-1 transition-opacity hover:opacity-85"
          >
            <BrandLogo size="sm" />
          </Link>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Rechercher dans l'ENT"
            className="flex min-h-8 w-full items-center gap-2 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-2.5 py-1 text-[0.8125rem] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Search
              className="h-[15px] w-[15px] shrink-0"
              aria-hidden="true"
            />
            <span>Rechercher</span>
            <kbd className="ml-auto rounded-[5px] border border-[var(--border-desktop)] px-1.5 py-[1px] font-sans text-[0.6875rem] text-[var(--text-secondary)]">
              ⌘K
            </kbd>
          </button>

          <nav className="flex flex-1 flex-col gap-0.5">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-[34px] items-center gap-2.5 rounded-[8px] px-2.5 py-1 text-sm transition-colors ${
                    isActive
                      ? "bg-[var(--bg-nav-active)] font-semibold text-[var(--text-primary)]"
                      : "font-medium text-[var(--text-nav)] hover:bg-[var(--bg-nav-active)]/60 hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon
                    className={`h-[18px] w-[18px] shrink-0 ${
                      isActive ? "text-[#E70021]" : "text-[var(--text-secondary)]"
                    }`}
                    strokeWidth={isActive ? 2.1 : 1.8}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Quick Suggestion Trigger + Sidebar Footer */}
          <div className="mt-auto flex flex-col gap-2">
            <button
              type="button"
              onClick={() => openSuggestions("suggestion")}
              className="flex min-h-[34px] w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1 text-left text-[0.8125rem] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-nav-active)]/60 hover:text-[var(--text-primary)] cursor-pointer"
            >
              <MessageSquarePlus
                className="h-[17px] w-[17px] shrink-0"
                strokeWidth={1.8}
                aria-hidden="true"
              />
              <span>Suggestions</span>
            </button>

            <div className="flex items-center gap-2.5 border-t border-[var(--border-desktop)] px-1.5 pt-2.5 pb-1">
            <Link
              href="/profil"
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg transition-opacity hover:opacity-85"
            >
              <UserAvatar
                size={32}
                src={profilePhoto}
                alt={sidebarIdentity.name}
              />
              <div className="min-w-0 flex-1 leading-[1.3]">
                <p className="truncate text-[0.8125rem] font-semibold text-[var(--text-primary)]">
                  {sidebarIdentity.name}
                </p>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  {sidebarIdentity.subtitle}
                </p>
              </div>
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              title="Changer de thème"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-nav-active)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Sun
                className="hidden h-[17px] w-[17px] dark:inline"
                aria-hidden="true"
              />
              <Moon
                className="inline h-[17px] w-[17px] dark:hidden"
                aria-hidden="true"
              />
              <span className="visually-hidden hidden dark:inline">
                Passer en thème clair
              </span>
              <span className="visually-hidden inline dark:hidden">
                Passer en thème sombre
              </span>
            </button>
          </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex min-h-screen flex-col md:pl-[240px]">
          {/* Demo Mode Banner */}
          {effectiveIsDemo && (
            <div
              role="status"
              className="flex items-center justify-center gap-2 border-b border-[var(--border-desktop)] bg-[var(--bg-sidebar)] px-4 py-1.5 text-xs text-[var(--text-secondary)]"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E70021]"
              />
              <span className="font-semibold text-[var(--text-primary)]">
                Mode Démo
              </span>
              <span className="truncate">
                · Données fictives ISEN4 Développement Logiciel
              </span>
            </div>
          )}

          {/* Offline Banner */}
          {!isOnline && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--status-warning-soft)] px-4 py-2 text-[0.8125rem] text-[var(--status-warning)]"
            >
              <span className="flex items-center gap-2 font-medium">
                <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Hors ligne — Les cours et les notes affichés proviennent du
                  cache local.
                </span>
              </span>
            </div>
          )}

          {/* Partial Refresh Warning Banner */}
          {refreshError && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--status-warning-soft)] px-4 py-2 text-[0.8125rem] font-medium text-[var(--status-warning)]"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{refreshError}</span>
              </span>
              <button
                type="button"
                onClick={() => setRefreshError(null)}
                aria-label="Fermer l'alerte d'actualisation"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Page Content */}
          <main
            id="main-content"
            tabIndex={-1}
            className={
              fullBleedDesktop
                ? "flex-1 pb-[96px] md:pb-0"
                : "w-full flex-1 px-4 pt-3 pb-[104px] md:px-10 md:pt-7 md:pb-12"
            }
          >
            {fullBleedDesktop ? (
              children
            ) : (
              <div className="mx-auto w-full max-w-[1160px]">{children}</div>
            )}
          </main>
        </div>

        {/* Mobile Bottom Navigation (< md) */}
        <nav
          aria-label="Navigation mobile"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-nav-bar)] backdrop-blur-xl pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <div className="grid grid-cols-5">
            {MOBILE_NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-[58px] min-w-[44px] flex-col items-center justify-start gap-[2px] pt-[7px] pb-2 text-[0.6875rem] font-medium transition-colors ${
                    isActive
                      ? "text-[#E70021] dark:text-[#FF6B7A]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Icon
                    className={`h-[24px] w-[24px] shrink-0 ${
                      isActive ? "text-[#E70021]" : "text-[var(--text-secondary)]"
                    }`}
                    strokeWidth={isActive ? 2.1 : 1.6}
                    aria-hidden="true"
                  />
                  <span className="max-w-full truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        {searchOpen && (
          <GlobalSearchModal
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
          />
        )}

        {suggestionState.open && (
          <SuggestionModal
            open={suggestionState.open}
            initialKind={suggestionState.kind}
            currentPathname={pathname}
            onClose={() =>
              setSuggestionState((prev) => ({ ...prev, open: false }))
            }
          />
        )}
      </div>
    </ShellContext.Provider>
  );
}
