"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Phone,
  MapPin,
  GraduationCap,
  Users,
  ShieldCheck,
  Sun,
  Moon,
  Monitor,
  Trash2,
  LogOut,
  AlertCircle,
  RefreshCw,
  Check,
  RotateCcw,
  User,
  Info,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useTheme, type Theme } from "@/context/ThemeContext";
import {
  CACHE_TTL,
  IsenApiError,
  clearAllCache,
  fetchWithSWR,
  getCacheKey,
  getCachedEntry,
  isenApi,
} from "@/lib/isen-api";
import { DEMO_NOTATIONS, DEMO_PERSONAL_INFORMATIONS } from "@/lib/demo-data";
import {
  getMajors,
  getSemesters,
  getYears,
  type StructureSelection,
} from "@/data/structures_notes";
import { autoDetectCursus } from "@/lib/grades-engine";
import {
  clearSavedCursus,
  resolveActiveCursus,
  saveCursus,
  useSavedCursus,
} from "@/lib/cursus-storage";
import {
  normalizePersonalInformations,
  type NormalizedAddress,
} from "@/lib/personal-info-parser";
import type { Notation, PersonalInformations } from "@/types/isen";

function BooleanBadge({
  value,
  trueLabel = "Oui",
  falseLabel = "Non",
}: {
  value: boolean | null;
  trueLabel?: string;
  falseLabel?: string;
}) {
  if (value === null) {
    return (
      <span className="inline-flex items-center rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-xs font-medium text-[var(--text-muted)]">
        Non transmis
      </span>
    );
  }
  return (
    <span
      className={`mono-num inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold ${
        value
          ? "bg-[var(--status-success-soft)] text-[var(--status-success)]"
          : "bg-[var(--status-danger-soft)] text-[var(--status-danger)]"
      }`}
    >
      {value ? trueLabel : falseLabel}
    </span>
  );
}

function InfoFieldRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
}) {
  const display = value && value.trim() ? value.trim() : "—";
  return (
    <div className="flex flex-col gap-0.5 border-b border-[var(--border-subtle)]/70 py-2 last:border-b-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="shrink-0 text-xs font-medium text-[var(--text-secondary)]">
        {label}
      </dt>
      <dd
        className={`text-sm font-medium text-[var(--text-primary)] [overflow-wrap:anywhere] sm:text-right ${
          mono ? "mono-num" : ""
        }`}
      >
        {display}
      </dd>
    </div>
  );
}

function InfoMultiRow({
  label,
  values,
  mono = false,
}: {
  label: string;
  values: string[];
  mono?: boolean;
}) {
  const cleanValues = values.map((v) => v.trim()).filter(Boolean);
  return (
    <div className="flex flex-col gap-1 border-b border-[var(--border-subtle)]/70 py-2 last:border-b-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <dt className="shrink-0 text-xs font-medium text-[var(--text-secondary)]">
        {label}
      </dt>
      <dd
        className={`space-y-0.5 text-sm font-medium text-[var(--text-primary)] [overflow-wrap:anywhere] sm:text-right ${
          mono ? "mono-num" : ""
        }`}
      >
        {cleanValues.length > 0 ? (
          cleanValues.map((val, idx) => <div key={`${val}-${idx}`}>{val}</div>)
        ) : (
          <span className="text-[var(--text-muted)]">—</span>
        )}
      </dd>
    </div>
  );
}

function AddressStructuredCard({
  title,
  address,
}: {
  title: string;
  address: NormalizedAddress;
}) {
  return (
    <section className="surface-card rounded-2xl p-5">
      <div className="mb-2 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <MapPin className="h-4 w-4 text-[#e70021] dark:text-[#ff3b52]" />
        <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
          {title}
        </h3>
      </div>
      <dl>
        <InfoFieldRow label="Titre" value={address.title} />
        <InfoFieldRow label="Nom et prénom" value={address.name} />
        <InfoFieldRow label="Rue (ligne 1)" value={address.streetAddressLine1} />
        <InfoFieldRow label="Rue (ligne 2)" value={address.streetAddressLine2} />
        {address.streetAddressLine3 && (
          <InfoFieldRow
            label="Rue (ligne 3)"
            value={address.streetAddressLine3}
          />
        )}
        <InfoFieldRow
          label="Code postal ville"
          value={address.postalCodeCity}
          mono
        />
        <InfoFieldRow label="Pays" value={address.country} />
      </dl>
    </section>
  );
}

export default function ProfilPage() {
  const router = useRouter();
  const {
    token,
    isDemo,
    isAuthenticated,
    isLoading,
    lastUpdated,
    logout,
    handleAuthError,
  } = useAuth();
  const { theme, setTheme } = useTheme();

  const [fetchedInfo, setFetchedInfo] = useState<PersonalInformations | null>(
    null
  );
  const [fetchedNotations, setFetchedNotations] = useState<Notation[]>([]);
  const [isFetching, setIsFetching] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [cacheCleared, setCacheCleared] = useState(false);
  const [cursusSaved, setCursusSaved] = useState(false);
  const [profileTab, setProfileTab] = useState<"general" | "complement">(
    "general"
  );
  const cursusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const savedCursus = useSavedCursus();

  useEffect(() => {
    return () => {
      if (cursusTimerRef.current) {
        clearTimeout(cursusTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    let cancelled = false;
    const load = async () => {
      const cacheKey = getCacheKey("personal_info");
      const cached = getCachedEntry<PersonalInformations>(cacheKey);
      if (cached) {
        setFetchedInfo(cached.data);
        setIsFetching(false);
      } else {
        setIsFetching(true);
      }
      setIsRevalidating(false);
      setError(null);

      try {
        const res = await fetchWithSWR(
          cacheKey,
          CACHE_TTL.PERSONAL_INFO,
          () => isenApi.getPersonalInformations(token),
          {
            onRevalidate: ({ data, changed }) => {
              if (!cancelled && changed) {
                setFetchedInfo(data);
              }
            },
            onRevalidateError: (err) => {
              if (!cancelled) {
                handleAuthError(err);
              }
            },
          }
        );
        if (!cancelled) {
          if (!cached) {
            setFetchedInfo(res.data);
          }
          if (res.isRevalidating && res.revalidationPromise) {
            setIsRevalidating(true);
            void res.revalidationPromise.finally(() => {
              if (!cancelled) {
                setIsRevalidating(false);
              }
            });
          }
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled && !cached) {
          setError(
            err instanceof IsenApiError
              ? err.message
              : "Impossible de charger vos informations personnelles."
          );
        }
      } finally {
        if (!cancelled) {
          setIsFetching(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [
    isLoading,
    isAuthenticated,
    isDemo,
    token,
    lastUpdated.personalInfo,
    retryTick,
    handleAuthError,
  ]);

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    let cancelled = false;
    const loadNotations = async () => {
      const cacheKey = getCacheKey("notations");
      const cached = getCachedEntry<Notation[]>(cacheKey);
      if (cached) {
        setFetchedNotations(cached.data);
      }
      try {
        const res = await fetchWithSWR(
          cacheKey,
          CACHE_TTL.NOTATIONS,
          () => isenApi.getNotations(token),
          {
            onRevalidate: ({ data, changed }) => {
              if (!cancelled && changed) {
                setFetchedNotations(data);
              }
            },
            onRevalidateError: (err) => {
              if (!cancelled) {
                handleAuthError(err);
              }
            },
          }
        );
        if (!cancelled && !cached) {
          setFetchedNotations(res.data);
        }
      } catch (err) {
        if (!cached) {
          handleAuthError(err);
        }
      }
    };

    void loadNotations();
    return () => {
      cancelled = true;
    };
  }, [
    isLoading,
    isAuthenticated,
    isDemo,
    token,
    lastUpdated.notations,
    handleAuthError,
  ]);

  const info = useMemo(
    () => (isDemo ? DEMO_PERSONAL_INFORMATIONS : fetchedInfo),
    [isDemo, fetchedInfo]
  );

  const normalized = useMemo(
    () => (info ? normalizePersonalInformations(info) : null),
    [info]
  );

  const notations = useMemo(
    () => (isDemo ? DEMO_NOTATIONS : fetchedNotations),
    [isDemo, fetchedNotations]
  );

  const detectedCursus = useMemo(
    () => autoDetectCursus(notations),
    [notations]
  );

  const activeSelection = useMemo(
    () => resolveActiveCursus(savedCursus, detectedCursus),
    [savedCursus, detectedCursus]
  );

  const years = useMemo(() => getYears(), []);
  const majors = useMemo(
    () => getMajors(activeSelection.year, activeSelection.semester),
    [activeSelection.year, activeSelection.semester]
  );

  const showAutoDetectReset =
    savedCursus !== null &&
    detectedCursus !== null &&
    (savedCursus.year !== detectedCursus.year ||
      savedCursus.semester !== detectedCursus.semester ||
      savedCursus.major !== detectedCursus.major);

  const triggerCursusSavedFeedback = () => {
    if (cursusTimerRef.current) {
      clearTimeout(cursusTimerRef.current);
    }
    setCursusSaved(true);
    cursusTimerRef.current = setTimeout(() => {
      setCursusSaved(false);
      cursusTimerRef.current = null;
    }, 2500);
  };

  const handleYearChange = (nextYear: string) => {
    const nextSemesters = getSemesters(nextYear);
    const nextSem = nextSemesters[0] ?? "";
    const nextMajors = getMajors(nextYear, nextSem);
    const nextMajor = nextMajors[0] ?? "";
    const next: StructureSelection = {
      year: nextYear,
      semester: nextSem,
      major: nextMajor,
    };
    saveCursus(next);
    triggerCursusSavedFeedback();
  };

  const handleMajorChange = (nextMajor: string) => {
    const next: StructureSelection = {
      ...activeSelection,
      major: nextMajor,
    };
    saveCursus(next);
    triggerCursusSavedFeedback();
  };

  const handleResetCursus = () => {
    clearSavedCursus();
    triggerCursusSavedFeedback();
  };

  const initials = useMemo(() => {
    if (!info) return "IS";
    const first = info.firstName?.trim().charAt(0) ?? "";
    const last = info.name?.trim().charAt(0) ?? "";
    return (first + last).toUpperCase() || "IS";
  }, [info]);

  const handleClearCache = () => {
    clearAllCache();
    setCacheCleared(true);
    setTimeout(() => setCacheCleared(false), 3000);
  };

  const handleLogout = () => {
    logout();
    router.replace("/login");
  };

  return (
    <AppShell title="Profil" isRefreshing={isRevalidating}>
      <div className="space-y-6">
        {error && (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-3 rounded-xl border border-[#e70021]/30 bg-[var(--status-danger-soft)] p-4 text-sm text-[var(--status-danger)] sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg bg-[#e70021] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b4001a] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          </div>
        )}

        {/* Identity Header */}
        {isFetching && !normalized ? (
          <div className="h-28 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
        ) : normalized ? (
          <section className="surface-card flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:p-6">
            <div className="mono-num flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[#e70021] text-xl font-bold tracking-tight text-white shadow-sm">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#3a8fb7] dark:text-[#80b8d3]">
                Dossier étudiant WebAurion
              </p>
              <h2 className="mt-0.5 font-display text-xl font-bold text-[var(--text-primary)] [overflow-wrap:anywhere]">
                {[
                  normalized.identity.title,
                  normalized.identity.firstName,
                  normalized.identity.middleNames,
                  normalized.identity.name,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </h2>
              {normalized.contacts.personalEmails[0] && (
                <p className="mt-0.5 truncate text-sm text-[#3a8fb7] dark:text-[#80b8d3]">
                  {normalized.contacts.personalEmails[0]}
                </p>
              )}
              <p className="mt-1 text-xs text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                {[
                  normalized.identity.birthDate
                    ? `Né(e) le ${normalized.identity.birthDate}`
                    : "",
                  normalized.identity.birthPlace
                    ? `à ${normalized.identity.birthPlace}`
                    : "",
                  normalized.identity.birthCountry
                    ? `· ${normalized.identity.birthCountry}`
                    : "",
                  normalized.identity.nationality
                    ? `· Nationalité ${normalized.identity.nationality}`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            </div>
          </section>
        ) : null}

        {/* Cursus Selection */}
        <section
          aria-label="Sélection du cursus"
          className="surface-card space-y-4 rounded-2xl p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <GraduationCap className="mt-0.5 h-5 w-5 shrink-0 text-[#3a8fb7] dark:text-[#80b8d3]" />
              <div>
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Cursus académique
                </h3>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Sélectionnez votre année et votre cursus. Le semestre se
                  choisit dans l&apos;onglet Notes.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {cursusSaved ? (
                <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[var(--status-success-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--status-success)]">
                  <Check className="h-3.5 w-3.5" />
                  <span>Enregistré</span>
                </span>
              ) : showAutoDetectReset ? (
                <button
                  type="button"
                  onClick={handleResetCursus}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#3a8fb7] dark:text-[#80b8d3]" />
                  <span>Détection auto</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="select-year"
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Année
              </label>
              <select
                id="select-year"
                value={activeSelection.year}
                onChange={(e) => handleYearChange(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-medium text-[var(--text-primary)] focus:border-[#3a8fb7] focus:outline-none dark:focus:border-[#80b8d3]"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="select-major"
                className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Cursus
              </label>
              <select
                id="select-major"
                value={activeSelection.major}
                onChange={(e) => handleMajorChange(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm font-medium text-[var(--text-primary)] focus:border-[#3a8fb7] focus:outline-none dark:focus:border-[#80b8d3]"
              >
                {majors.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* App Preferences & Actions */}
        <section
          aria-label="Préférences et session"
          className="surface-card space-y-5 rounded-2xl p-5"
        >
          <div>
            <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
              Apparence
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Choisissez le thème d&apos;affichage de l&apos;application.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {(
                [
                  { value: "light", label: "Clair", icon: Sun },
                  { value: "dark", label: "Sombre", icon: Moon },
                  { value: "system", label: "Système", icon: Monitor },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTheme(opt.value as Theme)}
                    aria-pressed={active}
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors sm:text-sm cursor-pointer ${
                      active
                        ? "border-[#1e2042] bg-[#1e2042] text-white dark:border-[#e70021] dark:bg-[#e70021]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={handleClearCache}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer"
            >
              {cacheCleared ? (
                <>
                  <Check className="h-4 w-4 text-[var(--status-success)]" />
                  <span>Cache local vidé</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>Vider le cache local</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#e70021] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#b4001a] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Déconnexion</span>
            </button>
          </div>
        </section>

        {/* Personal Info Tabbed Section */}
        {normalized && (
          <div className="space-y-4">
            <div
              role="tablist"
              aria-label="Sections du profil"
              className="surface-card grid w-full grid-cols-2 gap-1 rounded-xl p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={profileTab === "general"}
                onClick={() => setProfileTab("general")}
                className={`flex min-h-[44px] w-full items-center justify-center rounded-lg px-3 text-center text-xs font-semibold transition-colors sm:px-4 sm:text-sm cursor-pointer ${
                  profileTab === "general"
                    ? "bg-[#1e2042] text-white dark:bg-[#e70021]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Informations Générales
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={profileTab === "complement"}
                onClick={() => setProfileTab("complement")}
                className={`flex min-h-[44px] w-full items-center justify-center rounded-lg px-3 text-center text-xs font-semibold transition-colors sm:px-4 sm:text-sm cursor-pointer ${
                  profileTab === "complement"
                    ? "bg-[#1e2042] text-white dark:bg-[#e70021]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Complément
              </button>
            </div>

            {profileTab === "general" ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Identité (Photo 1) */}
                  <section className="surface-card rounded-2xl p-5">
                    <div className="mb-2 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                      <User className="h-4 w-4 text-[#3a8fb7] dark:text-[#80b8d3]" />
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                        Identité
                      </h3>
                    </div>
                    <dl>
                      <InfoFieldRow
                        label="Titre"
                        value={normalized.identity.title}
                      />
                      <InfoFieldRow
                        label="Nom"
                        value={normalized.identity.name}
                      />
                      <InfoFieldRow
                        label="Prénom"
                        value={normalized.identity.firstName}
                      />
                      <InfoFieldRow
                        label="Autres prénoms"
                        value={normalized.identity.middleNames}
                      />
                      <InfoFieldRow
                        label="Sexe"
                        value={normalized.identity.sex}
                      />
                      <InfoFieldRow
                        label="Date naissance"
                        value={normalized.identity.birthDate}
                        mono
                      />
                      <InfoFieldRow
                        label="Code postal ville naissance"
                        value={normalized.identity.birthPlace}
                        mono
                      />
                      <InfoFieldRow
                        label="Nationalité"
                        value={normalized.identity.nationality}
                      />
                      {normalized.identity.birthCountry && (
                        <InfoFieldRow
                          label="Pays de naissance"
                          value={normalized.identity.birthCountry}
                        />
                      )}
                    </dl>
                  </section>

                  {/* Coordonnées (Photo 6) */}
                  <section className="surface-card rounded-2xl p-5">
                    <div className="mb-2 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                      <Phone className="h-4 w-4 text-[#e70021] dark:text-[#ff3b52]" />
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                        Coordonnées
                      </h3>
                    </div>
                    <dl>
                      <InfoMultiRow
                        label="Téléphone personnel"
                        values={normalized.contacts.personalPhones}
                        mono
                      />
                      <InfoMultiRow
                        label="Téléphone parents"
                        values={normalized.contacts.parentsPhones}
                        mono
                      />
                      <InfoMultiRow
                        label="Email pour l'envoi des bulletins"
                        values={normalized.contacts.reportSendingEmails}
                      />
                      <InfoMultiRow
                        label="Email parents"
                        values={normalized.contacts.parentsEmails}
                      />
                      <InfoMultiRow
                        label="Email personnel"
                        values={normalized.contacts.personalEmails}
                      />
                    </dl>
                  </section>
                </div>

                {/* 4 Adresses (Photos 2–5) */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <AddressStructuredCard
                    title="Adresse personnelle"
                    address={normalized.addresses.personal}
                  />
                  <AddressStructuredCard
                    title="Adresse parents"
                    address={normalized.addresses.parents}
                  />
                  <AddressStructuredCard
                    title="Adresse pour l'envoi du bulletin"
                    address={normalized.addresses.reportSending}
                  />
                  <AddressStructuredCard
                    title="Adresse de facturation"
                    address={normalized.addresses.billing}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {normalized.isComplementTruncatedByApi && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-xl border border-[#3a8fb7]/35 bg-[var(--isen-sky-soft)] px-4 py-3 text-xs text-[var(--text-primary)]"
                  >
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3a8fb7] dark:text-[#80b8d3]" />
                    <span>
                      L&apos;API WebAurion (api-ent.isenengineering.fr) ne
                      transmet actuellement qu&apos;une partie des champs de
                      l&apos;onglet Complément suite à un décalage côté serveur.
                      Seuls les champs reçus sont affichés.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Baccalauréat (Photo 7) */}
                  <section className="surface-card rounded-2xl p-5">
                    <div className="mb-2 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                      <GraduationCap className="h-4 w-4 text-[#3a8fb7] dark:text-[#80b8d3]" />
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                        Baccalauréat
                      </h3>
                    </div>
                    <dl>
                      <InfoFieldRow
                        label="Année d'obtention du bac"
                        value={normalized.bac.year}
                        mono
                      />
                      <InfoFieldRow
                        label="Série du BAC"
                        value={normalized.bac.type}
                      />
                      {normalized.bac.otherTypeDetail && (
                        <InfoFieldRow
                          label="Détail autre série du BAC"
                          value={normalized.bac.otherTypeDetail}
                        />
                      )}
                      {normalized.bac.spe1 && (
                        <InfoFieldRow
                          label="Terminale générale spé 1"
                          value={normalized.bac.spe1}
                        />
                      )}
                      {normalized.bac.spe2 && (
                        <InfoFieldRow
                          label="Terminale générale spé 2"
                          value={normalized.bac.spe2}
                        />
                      )}
                      {normalized.bac.abandonedSpe && (
                        <InfoFieldRow
                          label="Terminale générale spé abandonnée"
                          value={normalized.bac.abandonedSpe}
                        />
                      )}
                      {normalized.bac.note && (
                        <InfoFieldRow
                          label="Moyenne du BAC"
                          value={normalized.bac.note}
                          mono
                        />
                      )}
                      {normalized.bac.merit && (
                        <InfoFieldRow
                          label="Mention du bac"
                          value={normalized.bac.merit}
                        />
                      )}
                      {normalized.bac.academy && (
                        <InfoFieldRow
                          label="Académie du bac"
                          value={normalized.bac.academy}
                        />
                      )}
                      {normalized.bac.school && (
                        <InfoFieldRow
                          label="Établissement du Bac"
                          value={normalized.bac.school}
                        />
                      )}
                      {normalized.bac.schoolCode && (
                        <InfoFieldRow
                          label="Code établissement"
                          value={normalized.bac.schoolCode}
                          mono
                        />
                      )}
                    </dl>
                  </section>

                  {/* Dernier diplôme obtenu (Photo 8 top) */}
                  <section className="surface-card rounded-2xl p-5">
                    <div className="mb-2 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                      <GraduationCap className="h-4 w-4 text-[#e70021] dark:text-[#ff3b52]" />
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                        Dernier diplôme obtenu
                      </h3>
                    </div>
                    <dl>
                      <InfoFieldRow
                        label="Type du dernier diplôme obtenu (dont prépa)"
                        value={normalized.lastDiploma.type}
                      />
                      {(normalized.lastDiploma.school ||
                        !normalized.isComplementTruncatedByApi) && (
                        <InfoFieldRow
                          label="Établissement dernier diplôme obtenu (dont prépa)"
                          value={normalized.lastDiploma.school}
                        />
                      )}
                      {(normalized.lastDiploma.schoolCode ||
                        !normalized.isComplementTruncatedByApi) && (
                        <InfoFieldRow
                          label="Code établissement dernier diplôme obtenu (dont prépa)"
                          value={normalized.lastDiploma.schoolCode}
                          mono
                        />
                      )}
                    </dl>
                  </section>

                  {/* Responsables légaux (Photo 8 middle) */}
                  <section className="surface-card rounded-2xl p-5">
                    <div className="mb-2 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                      <Users className="h-4 w-4 text-[#3a8fb7] dark:text-[#80b8d3]" />
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                        Responsables légaux
                      </h3>
                    </div>
                    <dl>
                      <InfoFieldRow
                        label="NOM du père"
                        value={normalized.parents.father.name}
                      />
                      <InfoFieldRow
                        label="Prénom du père"
                        value={normalized.parents.father.firstName}
                      />
                      <InfoFieldRow
                        label="Profession du père"
                        value={normalized.parents.father.occupation}
                      />
                      <InfoFieldRow
                        label="NOM de la mère"
                        value={normalized.parents.mother.name}
                      />
                      <InfoFieldRow
                        label="Prénom de la mère"
                        value={normalized.parents.mother.firstName}
                      />
                      <InfoFieldRow
                        label="Profession de la mère"
                        value={normalized.parents.mother.occupation}
                      />
                    </dl>
                  </section>

                  {/* Autorisations & Chartes (Photo 8 bottom) */}
                  <section className="surface-card rounded-2xl p-5">
                    <div className="mb-3 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                      <ShieldCheck className="h-4 w-4 text-[var(--status-success)]" />
                      <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                        Autorisations &amp; Chartes
                      </h3>
                    </div>
                    <div className="space-y-3 text-sm">
                      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)]/70 pb-2.5">
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          Utilisation de mon image à des fins de promotion de
                          mon école
                        </span>
                        <BooleanBadge
                          value={normalized.authorizations.personalImage}
                          trueLabel="Accepte"
                          falseLabel="Refuse"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)]/70 pb-2.5">
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          Règlement intérieur
                        </span>
                        <BooleanBadge
                          value={normalized.authorizations.globalRules}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          Charte vie étudiante
                        </span>
                        <BooleanBadge
                          value={normalized.authorizations.studentLifeCharter}
                        />
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
