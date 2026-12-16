"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  BookMarked,
  Download,
  FileText,
  Info,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ApiErrorBanner } from "@/components/ui/ApiErrorBanner";
import { useAuth } from "@/context/AuthContext";
import { useMediaQuery } from "@/lib/use-media-query";
import { useSavedCursus } from "@/lib/cursus-storage";
import { autoDetectCursus } from "@/lib/grades-engine";
import {
  CACHE_TTL,
  IsenApiError,
  fetchWithSWR,
  getCacheKey,
  getCachedEntry,
  isenApi,
  useCacheVersion,
} from "@/lib/isen-api";
import { DEMO_NOTATIONS, DEMO_PERSONAL_INFORMATIONS } from "@/lib/demo-data";
import { getSemesters } from "@/data/structures_notes";
import { createCursusSubjectMatcher } from "@/lib/annales-curriculum";
import {
  DEMO_ANNALES,
  DOC_TYPE_META,
  formatFileSize,
  getFileFormatLabel,
  type AnnaleDocType,
  type AnnaleItem,
} from "@/lib/annales-types";
import type { Notation, PersonalInformations } from "@/types/isen";

const AnnaleUploadModal = dynamic(
  () =>
    import("@/components/annales/AnnaleUploadModal").then(
      (m) => m.AnnaleUploadModal
    ),
  { ssr: false }
);

const DOC_TYPES: { value: "" | AnnaleDocType; label: string }[] = [
  { value: "", label: "Tous types" },
  { value: "sujet", label: "Sujet" },
  { value: "corrige", label: "Corrigé" },
  { value: "sujet_corrige", label: "Sujet + Corrigé" },
  { value: "fiche", label: "Fiche" },
];

export default function AnnalesPage() {
  const { token, isDemo, isAuthenticated, handleAuthError } = useAuth();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const savedCursus = useSavedCursus();
  const cacheVersion = useCacheVersion();

  // Ensure notations & personal_info are warmed if the user lands directly on /annales
  useEffect(() => {
    if (!isAuthenticated || isDemo || !token) return;
    const notationsKey = getCacheKey("notations");
    if (!savedCursus && !getCachedEntry<Notation[]>(notationsKey)) {
      void fetchWithSWR(notationsKey, CACHE_TTL.NOTATIONS, () =>
        isenApi.getNotations(token)
      ).catch(() => {});
    }
    const infoKey = getCacheKey("personal_info");
    if (!getCachedEntry<PersonalInformations>(infoKey)) {
      void fetchWithSWR(infoKey, CACHE_TTL.PERSONAL_INFO, () =>
        isenApi.getPersonalInformations(token)
      ).catch(() => {});
    }
  }, [isAuthenticated, isDemo, token, savedCursus]);

  const activeCursus = useMemo(() => {
    void cacheVersion;
    if (savedCursus) return savedCursus;
    if (isDemo) return autoDetectCursus(DEMO_NOTATIONS);
    const cachedNotations =
      getCachedEntry<Notation[]>(getCacheKey("notations"))?.data ?? [];
    return autoDetectCursus(cachedNotations);
  }, [savedCursus, isDemo, cacheVersion]);

  const studentName = useMemo(() => {
    void cacheVersion;
    if (isDemo) {
      return `${DEMO_PERSONAL_INFORMATIONS.firstName} ${DEMO_PERSONAL_INFORMATIONS.name}`.trim();
    }
    const info = getCachedEntry<PersonalInformations>(
      getCacheKey("personal_info")
    )?.data;
    if (!info) return "Étudiant ISEN";
    const full = [info.firstName, info.name].filter(Boolean).join(" ").trim();
    return full || "Étudiant ISEN";
  }, [isDemo, cacheVersion]);

  const studentYear = activeCursus?.year ?? "ISEN4";
  const studentMajor = activeCursus?.major ?? "DEV_LOGICIEL";

  const semestersForYear = useMemo(
    () => getSemesters(studentYear),
    [studentYear]
  );

  const [remoteItems, setRemoteItems] = useState<AnnaleItem[]>([]);
  const [configured, setConfigured] = useState(true);
  const [isLoading, setIsLoading] = useState(!isDemo);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [selectedSemester, setSelectedSemester] = useState<string>("");
  const [selectedDocType, setSelectedDocType] = useState<"" | AnnaleDocType>(
    ""
  );
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("q") ?? "";
  });
  const [uploadOpen, setUploadOpen] = useState(false);

  const items = useMemo(() => {
    if (isDemo) {
      const matcher = createCursusSubjectMatcher(studentYear, studentMajor);
      return DEMO_ANNALES.filter((a) => matcher.matches(a));
    }
    return remoteItems;
  }, [isDemo, studentYear, studentMajor, remoteItems]);

  const handleRefresh = useCallback(() => {
    if (isDemo) return;
    setIsLoading(true);
    setFetchError(null);
    setReloadNonce((n) => n + 1);
  }, [isDemo]);

  useEffect(() => {
    if (!isAuthenticated || isDemo || !token) return;
    let cancelled = false;

    const fetchAnnales = async () => {
      try {
        const res = await fetch(
          `/api/annales?year=${encodeURIComponent(studentYear)}&major=${encodeURIComponent(studentMajor)}`,
          {
            headers: { Token: token },
            cache: "no-store",
          }
        );
        const data = (await res.json().catch(() => ({}))) as {
          items?: AnnaleItem[];
          configured?: boolean;
          error?: string;
        };
        if (cancelled) return;
        if (res.status === 401) {
          handleAuthError(
            new IsenApiError(
              401,
              "UNAUTHORIZED",
              data.error || "Session WebAurion expirée"
            )
          );
          return;
        }
        if (!res.ok) {
          setFetchError(
            data.error || "Impossible de charger les annales pour le moment."
          );
          return;
        }
        setFetchError(null);
        setConfigured(data.configured !== false);
        setRemoteItems(data.items ?? []);
      } catch {
        if (!cancelled) {
          setFetchError("Erreur réseau lors du chargement des annales.");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void fetchAnnales();
    return () => {
      cancelled = true;
    };
  }, [
    isAuthenticated,
    isDemo,
    token,
    studentYear,
    studentMajor,
    reloadNonce,
    handleAuthError,
  ]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedSemester && item.semester !== selectedSemester) return false;
      if (selectedDocType && item.doc_type !== selectedDocType) return false;
      if (q) {
        const hay =
          `${item.title} ${item.subject} ${item.semester} ${item.academic_year}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedSemester, selectedDocType, searchQuery]);

  // Group filtered annales by subject for clean scanning
  const groupedBySubject = useMemo(() => {
    const map = new Map<string, AnnaleItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.subject) ?? [];
      list.push(item);
      map.set(item.subject, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) =>
      a.localeCompare(b, "fr")
    );
  }, [filteredItems]);

  const hasFilters = Boolean(selectedSemester || selectedDocType || searchQuery);

  return (
    <AppShell onRefresh={handleRefresh} isRefreshing={!isDemo && isLoading}>
      <div className="space-y-5">
        {/* Header */}
        {isDesktop ? (
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-[28px] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
                Annales de partiels
              </h1>
              <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                Sujets, corrigés et fiches validés pour ton cursus ({studentYear}{" "}
                · {studentMajor}).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex h-[36px] items-center gap-1.5 rounded-[8px] bg-[#E70021] px-3.5 text-[14px] font-medium text-white transition-colors hover:bg-[var(--tint-hover)] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Déposer une annale</span>
            </button>
          </header>
        ) : (
          <header className="space-y-3">
            <div className="flex items-end justify-between gap-3 px-1">
              <div>
                <h1 className="text-[32px] font-bold leading-[1.15] tracking-[0.01em] text-[var(--text-primary)]">
                  Annales
                </h1>
                <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                  {studentYear} · {studentMajor}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="inline-flex h-[38px] items-center gap-1.5 rounded-full bg-[#E70021] px-4 text-[14px] font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Déposer</span>
              </button>
            </div>
          </header>
        )}

        {/* Setup notice if Supabase env vars are not yet configured */}
        {!configured && !isDemo && (
          <section className="flex items-start gap-3 rounded-[14px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-4 text-[14px]">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[var(--tint-text)]" />
            <div className="space-y-1">
              <p className="font-semibold text-[var(--text-primary)]">
                Stockage Supabase non encore configuré
              </p>
              <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                Ajoute{" "}
                <code className="rounded bg-[var(--bg-fill)] px-1.5 py-0.5 text-[12px]">
                  SUPABASE_URL
                </code>{" "}
                et{" "}
                <code className="rounded bg-[var(--bg-fill)] px-1.5 py-0.5 text-[12px]">
                  SUPABASE_SERVICE_ROLE_KEY
                </code>{" "}
                dans ton environnement puis exécute{" "}
                <code className="rounded bg-[var(--bg-fill)] px-1.5 py-0.5 text-[12px]">
                  supabase/annales.sql
                </code>{" "}
                pour activer les annales.
              </p>
            </div>
          </section>
        )}

        {/* Search & Filters */}
        <section
          aria-label="Filtres des annales"
          className="space-y-3 rounded-[14px] bg-[var(--bg-surface)] p-3.5 md:border md:border-[var(--border-desktop)] md:p-4"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une matière, un titre, une année…"
                aria-label="Rechercher dans les annales"
                className="h-[38px] w-full rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] pr-9 pl-9 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Effacer la recherche"
                  className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-fill)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal className="hidden h-4 w-4 text-[var(--text-secondary)] sm:block" />
              <select
                aria-label="Filtrer par type"
                value={selectedDocType}
                onChange={(e) =>
                  setSelectedDocType(e.target.value as "" | AnnaleDocType)
                }
                className="h-[38px] flex-1 rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-3 text-[13px] font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none sm:flex-none cursor-pointer"
              >
                {DOC_TYPES.map((t) => (
                  <option key={t.value || "all"} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Semester Pills */}
          <div className="noscroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedSemester("")}
              className={`h-[30px] shrink-0 rounded-full px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                selectedSemester === ""
                  ? "bg-[#E70021] text-white"
                  : "bg-[var(--bg-fill)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Tous semestres
            </button>
            {semestersForYear.map((sem) => (
              <button
                key={sem}
                type="button"
                onClick={() =>
                  setSelectedSemester((prev) => (prev === sem ? "" : sem))
                }
                className={`h-[30px] shrink-0 rounded-full px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                  selectedSemester === sem
                    ? "bg-[#E70021] text-white"
                    : "bg-[var(--bg-fill)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Semestre {sem}
              </button>
            ))}
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSemester("");
                  setSelectedDocType("");
                  setSearchQuery("");
                }}
                className="ml-auto shrink-0 px-2 text-[12px] font-medium text-[var(--tint-text)] hover:underline cursor-pointer"
              >
                Réinitialiser
              </button>
            )}
          </div>
        </section>

        {/* Error state */}
        {fetchError && (
          <ApiErrorBanner message={fetchError} onRetry={handleRefresh} />
        )}

        {/* Loading skeleton */}
        {!isDemo && isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-[88px] animate-pulse rounded-[14px] bg-[var(--bg-surface)]"
              />
            ))}
          </div>
        ) : groupedBySubject.length === 0 ? (
          <section className="flex flex-col items-center gap-3 rounded-[16px] bg-[var(--bg-surface)] px-6 py-12 text-center md:border md:border-[var(--border-desktop)]">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-fill)] text-[var(--text-secondary)]">
              <BookMarked className="h-6 w-6" />
            </span>
            <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
              {hasFilters
                ? "Aucune annale ne correspond à tes filtres"
                : "Aucune annale publiée pour le moment"}
            </h2>
            <p className="max-w-[360px] text-[14px] text-[var(--text-secondary)]">
              {hasFilters
                ? "Essaie d'élargir ta recherche ou de changer de promo."
                : "Sois le premier à partager un sujet ou un corrigé pour aider ta promo !"}
            </p>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="mt-1 inline-flex h-[40px] items-center gap-1.5 rounded-[10px] bg-[#E70021] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Déposer une annale</span>
            </button>
          </section>
        ) : (
          <div className="space-y-5">
            {groupedBySubject.map(([subject, subjectItems]) => (
              <section key={subject} className="space-y-2">
                <div className="flex items-baseline justify-between px-1">
                  <h2 className="text-[15px] font-bold text-[var(--text-primary)]">
                    {subject}
                  </h2>
                  <span className="text-[12px] text-[var(--text-secondary)]">
                    {subjectItems.length} document
                    {subjectItems.length > 1 ? "s" : ""}
                  </span>
                </div>

                <div className="divide-y divide-[var(--border-row)] overflow-hidden rounded-[14px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
                  {subjectItems.map((item) => {
                    const meta = DOC_TYPE_META[item.doc_type];
                    const downloadHref = isDemo
                      ? undefined
                      : item.download_url ||
                        `/api/annales/${encodeURIComponent(item.id)}/download`;
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-3.5 px-4 py-3.5"
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-fill)] text-[var(--text-primary)]"
                        >
                          <FileText className="h-[18px] w-[18px]" />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex rounded-[6px] px-2 py-[2px] text-[11px] font-semibold ${meta.pillClass}`}
                            >
                              {meta.shortLabel}
                            </span>
                            <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                              {item.year} · {item.semester} · {item.major}
                            </span>
                            <span className="text-[12px] text-[var(--text-tertiary)]">
                              • {item.academic_year}
                            </span>
                          </div>

                          <p className="mt-1 truncate text-[15px] font-semibold text-[var(--text-primary)]">
                            {item.title}
                          </p>

                          <p className="mt-0.5 truncate text-[12px] text-[var(--text-secondary)]">
                            {getFileFormatLabel(item.file_mime)} ·{" "}
                            {formatFileSize(item.file_size)} · par{" "}
                            {item.author_display}
                          </p>
                        </div>

                        {downloadHref ? (
                          <a
                            href={downloadHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-[36px] shrink-0 items-center gap-1.5 rounded-[9px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-3 text-[13px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[#E70021] hover:text-[var(--tint-text)]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Ouvrir</span>
                          </a>
                        ) : (
                          <span
                            title="Connecte-toi avec WebAurion pour télécharger les vraies annales"
                            className="inline-flex h-[36px] shrink-0 items-center gap-1.5 rounded-[9px] bg-[var(--bg-fill)] px-3 text-[12px] font-medium text-[var(--text-secondary)]"
                          >
                            Démo
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {/* Footer link to profile cursus */}
        <p className="px-1 text-[12px] text-[var(--text-secondary)]">
          Affichage filtré sur ton cursus ({studentYear} · {studentMajor}).{" "}
          <Link
            href="/profil"
            className="font-medium text-[var(--tint-text)] hover:underline"
          >
            Modifier mon cursus
          </Link>
        </p>
      </div>

      {uploadOpen && (
        <AnnaleUploadModal
          open={uploadOpen}
          isDemo={isDemo}
          defaultCursus={activeCursus}
          studentYear={studentYear}
          studentMajor={studentMajor}
          studentName={studentName}
          onClose={() => setUploadOpen(false)}
        />
      )}
    </AppShell>
  );
}
