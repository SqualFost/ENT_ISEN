"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Trash2,
  LogOut,
  Check,
  RotateCcw,
  CalendarPlus,
  Download,
  Lock,
  MessageSquarePlus,
  Bug,
} from "lucide-react";
import packageJson from "../../../package.json";
import { AppShell, useShellActions } from "@/components/layout/AppShell";
import { ApiErrorBanner } from "@/components/ui/ApiErrorBanner";
import { EntMark, UserAvatar } from "@/components/ui/BrandLogo";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  ComplementInfoCards,
  GeneralInfoCards,
  ProfilSyncRow,
  ThemeSegmentedButtons,
} from "@/components/profil/PersonalInfoSections";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import {
  CACHE_TTL,
  clearAllCache,
  fetchWithSWR,
  getCacheKey,
  isenApi,
  readAllCachedAgendaEvents,
} from "@/lib/isen-api";
import { useIsenResource } from "@/lib/use-isen-resource";
import { getWeekBounds } from "@/lib/date-utils";
import {
  DEMO_NOTATIONS,
  DEMO_PERSONAL_INFORMATIONS,
  getDemoAgenda,
} from "@/lib/demo-data";
import { parseScheduleEvents } from "@/lib/agenda-parser";
import {
  buildWebAurionIcsUrls,
  downloadIcsFile,
  getStoredWebAurionUsername,
} from "@/lib/ics-export";
import { useMediaQuery } from "@/lib/use-media-query";
import {
  getMajors,
  getSemesters,
  getYears,
} from "@/data/structures_notes";
import { autoDetectCursus } from "@/lib/grades-engine";
import {
  clearSavedCursus,
  resolveActiveCursus,
  saveCursus,
  useSavedCursus,
} from "@/lib/cursus-storage";
import { normalizePersonalInformations } from "@/lib/personal-info-parser";
import type {
  Notation,
  PersonalInformations,
  ScheduleEvent,
} from "@/types/isen";

const CalendarSubscribeModal = dynamic(
  () =>
    import("@/components/agenda/CalendarSubscribeModal").then(
      (m) => m.CalendarSubscribeModal
    ),
  { ssr: false }
);

function ProfileBannerAvatar({
  infoPhoto,
  fullName,
}: {
  infoPhoto?: string | null;
  fullName: string;
}) {
  const { profilePhoto } = useShellActions();
  return (
    <UserAvatar
      size={64}
      src={infoPhoto || profilePhoto}
      alt={`Photo de ${fullName}`}
    />
  );
}

function ProfileSuggestionSection() {
  const { openSuggestions } = useShellActions();
  return (
    <section
      aria-label="Suggestions et retours"
      className="flex flex-col gap-3 md:flex-row md:gap-6 md:py-7"
    >
      <div className="px-2 md:w-[280px] md:shrink-0 md:px-0">
        <h2 className="text-[0.9375rem] font-semibold text-[var(--text-primary)] md:text-sm">
          Suggestions
        </h2>
        <p className="mt-0.5 text-[0.8125rem] leading-[1.5] text-[var(--text-secondary)]">
          Une idée de fonctionnalité ou un bug ? Envoie ton retour directement
          depuis l&apos;ENT.
        </p>
      </div>
      <div className="min-w-0 flex-1">
        <div className="surface-card overflow-hidden rounded-[12px]">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div className="min-w-[180px] flex-1">
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Proposer une amélioration
              </div>
              <div className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)]">
                Partage une idée ou un retour d&apos;expérience sur l&apos;ENT.
              </div>
            </div>
            <button
              type="button"
              onClick={() => openSuggestions("suggestion")}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] bg-[#E70021] px-3 py-1 text-[0.8125rem] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] cursor-pointer"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>Proposer une idée</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 px-4 py-3.5">
            <div className="min-w-[180px] flex-1">
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Signaler un problème
              </div>
              <div className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)]">
                Un bug d&apos;affichage, de notes ou d&apos;agenda ? Envoie-nous
                le détail.
              </div>
            </div>
            <button
              type="button"
              onClick={() => openSuggestions("bug")}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 py-1 text-[0.8125rem] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              <Bug className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <span>Signaler un bug</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function ProfilPage() {
  const router = useRouter();
  const { token, isDemo, lastUpdated, logout } = useAuth();
  const { theme, setTheme } = useTheme();

  const {
    data: info,
    isFetching,
    isRevalidating,
    error,
    retry,
  } = useIsenResource<PersonalInformations | null>({
    cacheKey: getCacheKey("personal_info"),
    ttlMs: CACHE_TTL.PERSONAL_INFO,
    fetcher: (tok) => isenApi.getPersonalInformations(tok),
    demoData: DEMO_PERSONAL_INFORMATIONS,
    initialData: null,
    errorFallback: "Impossible de charger vos informations personnelles.",
    refreshDep: lastUpdated.personalInfo,
  });

  const { data: notations } = useIsenResource<Notation[]>({
    cacheKey: getCacheKey("notations"),
    ttlMs: CACHE_TTL.NOTATIONS,
    fetcher: (tok) => isenApi.getNotations(tok),
    demoData: DEMO_NOTATIONS,
    initialData: [],
    errorFallback: "",
    refreshDep: lastUpdated.notations,
    silentError: true,
  });

  const [cacheCleared, setCacheCleared] = useState(false);
  const [cursusSaved, setCursusSaved] = useState(false);
  const [subscribeOpen, setSubscribeOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"general" | "complement">(
    "general"
  );
  const cursusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const savedCursus = useSavedCursus();
  const isDesktop = useMediaQuery("(min-width: 768px)");

  useEffect(() => {
    return () => {
      if (cursusTimerRef.current) clearTimeout(cursusTimerRef.current);
    };
  }, []);

  const normalized = useMemo(
    () => (info ? normalizePersonalInformations(info) : null),
    [info]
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
    if (cursusTimerRef.current) clearTimeout(cursusTimerRef.current);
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
    saveCursus({ year: nextYear, semester: nextSem, major: nextMajor });
    triggerCursusSavedFeedback();
  };

  const handleMajorChange = (nextMajor: string) => {
    saveCursus({ ...activeSelection, major: nextMajor });
    triggerCursusSavedFeedback();
  };

  const handleResetCursus = () => {
    clearSavedCursus();
    triggerCursusSavedFeedback();
  };

  const handleClearCache = () => {
    clearAllCache();
    setCacheCleared(true);
    setTimeout(() => setCacheCleared(false), 3000);
  };

  const handleExportAgendaIcs = async () => {
    let rawEvents: ScheduleEvent[] = isDemo
      ? getDemoAgenda()
      : readAllCachedAgendaEvents();

    if (rawEvents.length === 0 && !isDemo && token) {
      try {
        const { startMs, endMs } = getWeekBounds();
        const res = await fetchWithSWR(
          getCacheKey(`agenda_${startMs}_${endMs}`),
          CACHE_TTL.AGENDA,
          () => isenApi.getAgenda(token, startMs, endMs)
        );
        rawEvents = res.data;
      } catch {
        // Ignore on-demand fetch error
      }
    }

    const parsed = parseScheduleEvents(rawEvents);
    if (parsed.length > 0) {
      downloadIcsFile(parsed, "ent-isen-emploi-du-temps.ics");
    }
  };

  const handleLogout = () => {
    if (token) {
      void isenApi.logout(token).catch(() => {});
    }
    logout();
    router.replace("/login");
  };

  const fullName = normalized
    ? [
        normalized.identity.firstName,
        normalized.identity.middleNames,
        normalized.identity.name,
      ]
        .filter(Boolean)
        .join(" ")
    : "Étudiant ISEN";

  const isenEmail = useMemo(() => {
    const resolved = buildWebAurionIcsUrls({
      username: isDemo ? null : getStoredWebAurionUsername(),
      firstName: info?.firstName,
      lastName: info?.name,
    });
    if (resolved?.slug) {
      return `${resolved.slug}@isen.yncrea.fr`;
    }
    return normalized?.contacts.personalEmails[0] ?? "";
  }, [isDemo, info?.firstName, info?.name, normalized]);

  return (
    <AppShell title="Profil" isRefreshing={isFetching || isRevalidating}>
      <div className="mx-auto max-w-[1040px] space-y-6">
        {/* Header */}
        <header className="px-1 md:px-0">
          <h1 className="text-[2.125rem] font-bold leading-[1.15] tracking-[0.01em] text-[var(--text-primary)] md:text-[1.75rem] md:tracking-[-0.01em]">
            Profil
          </h1>
          <p className="mt-1 hidden text-sm text-[var(--text-secondary)] md:block">
            Synchronisé depuis WebAurion à chaque connexion.
          </p>
        </header>

        {error && <ApiErrorBanner message={error} onRetry={retry} />}

        {/* Identity Banner Card */}
        {isFetching && !normalized ? (
          <div className="h-28 animate-pulse rounded-[12px] bg-[var(--bg-surface)]" />
        ) : (
          <section className="surface-card overflow-hidden rounded-[12px]">
            <div className="flex flex-wrap items-center gap-4 p-4 md:p-5">
              <ProfileBannerAvatar
                infoPhoto={info?.photo}
                fullName={fullName}
              />
              <div className="min-w-[200px] flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-[1.375rem] font-semibold text-[var(--text-primary)] md:text-2xl md:font-bold [overflow-wrap:anywhere]">
                    {fullName}
                  </h2>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--status-success-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--status-success)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-success-fill)]" />
                    Actif
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                  {activeSelection.year}, {activeSelection.major}
                </p>
                {isenEmail && (
                  <p className="mt-0.5 truncate text-[0.8125rem] text-[var(--text-secondary)]">
                    {isenEmail}
                  </p>
                )}
              </div>

              <div className="hidden gap-7 text-[0.8125rem] text-[var(--text-secondary)] md:flex">
                <div>
                  <div>Année</div>
                  <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                    {activeSelection.year}
                  </div>
                </div>
                <div>
                  <div>Semestre actif</div>
                  <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                    {activeSelection.semester}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Settings Sections (Desktop 2-col layout / Mobile grouped cards) */}
        <div className="space-y-6 md:space-y-0 md:divide-y md:divide-[var(--border-desktop)]">
          {/* 1. Cursus académique */}
          <section
            aria-label="Sélection du cursus"
            className="flex flex-col gap-3 md:flex-row md:gap-6 md:py-7"
          >
            <div className="px-2 md:w-[280px] md:shrink-0 md:px-0">
              <h2 className="text-[0.9375rem] font-semibold text-[var(--text-primary)] md:text-sm">
                Cursus académique
              </h2>
              <p className="mt-0.5 text-[0.8125rem] leading-[1.5] text-[var(--text-secondary)]">
                Sélectionne ton année et ta filière pour le calcul de moyenne et
                des ECTS.
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <div className="surface-card space-y-4 rounded-[12px] p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="select-year"
                      className="mb-1.5 block text-[0.8125rem] font-medium text-[var(--text-secondary)]"
                    >
                      Année
                    </label>
                    <select
                      id="select-year"
                      value={activeSelection.year}
                      onChange={(e) => handleYearChange(e.target.value)}
                      className="min-h-[40px] w-full rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none cursor-pointer"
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
                      className="mb-1.5 block text-[0.8125rem] font-medium text-[var(--text-secondary)]"
                    >
                      Cursus
                    </label>
                    <select
                      id="select-major"
                      value={activeSelection.major}
                      onChange={(e) => handleMajorChange(e.target.value)}
                      className="min-h-[40px] w-full rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-3 py-1.5 text-sm font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none cursor-pointer"
                    >
                      {majors.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {(cursusSaved || showAutoDetectReset) && (
                  <div className="flex items-center justify-end gap-2">
                    {cursusSaved ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--status-success-soft)] px-3 py-1 text-xs font-semibold text-[var(--status-success)]">
                        <Check className="h-3.5 w-3.5" />
                        <span>Enregistré</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResetCursus}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 py-1 text-[0.8125rem] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Détection auto</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 2. Suggestions & Retours */}
          <ProfileSuggestionSection />

          {/* 3. Préférences (Apparence + Calendrier .ics) */}
          <section
            aria-label="Préférences"
            className="flex flex-col gap-3 md:flex-row md:gap-6 md:py-7"
          >
            <div className="px-2 md:w-[280px] md:shrink-0 md:px-0">
              <h2 className="text-[0.9375rem] font-semibold text-[var(--text-primary)] md:text-sm">
                Préférences
              </h2>
              <p className="mt-0.5 text-[0.8125rem] leading-[1.5] text-[var(--text-secondary)]">
                Enregistrées localement sur cet appareil.
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <div className="surface-card overflow-hidden rounded-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-[180px] flex-1">
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      Apparence
                    </div>
                    <div className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)]">
                      Mode clair, sombre ou selon le système.
                    </div>
                  </div>
                  <ThemeSegmentedButtons theme={theme} onSelect={setTheme} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 px-4 py-3.5">
                  <div className="min-w-[180px] flex-1">
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      Calendrier externe (.ics)
                    </div>
                    <div className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)]">
                      Abonne-toi au flux WebAurion en direct (Apple, Google,
                      Outlook) ou télécharge un export ponctuel.
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSubscribeOpen(true)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] bg-[#E70021] px-3 py-1 text-[0.8125rem] font-medium text-white hover:bg-[var(--tint-hover)] cursor-pointer"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>S&apos;abonner</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportAgendaIcs}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 py-1 text-[0.8125rem] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Télécharger .ics</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 4. Synchronisation & Données */}
          <section
            aria-label="Synchronisation et confidentialité"
            className="flex flex-col gap-3 md:flex-row md:gap-6 md:py-7"
          >
            <div className="px-2 md:w-[280px] md:shrink-0 md:px-0">
              <h2 className="text-[0.9375rem] font-semibold text-[var(--text-primary)] md:text-sm">
                Synchronisation &amp; Données
              </h2>
              <p className="mt-0.5 text-[0.8125rem] leading-[1.5] text-[var(--text-secondary)]">
                Application 100 % autonome. Ton mot de passe n&apos;est jamais
                conservé.
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <div className="surface-card overflow-hidden rounded-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      Cache SWR
                    </div>
                    <div className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)]">
                      Données servies depuis le cache local puis revalidées.
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-[var(--status-success)]">
                    <span className="h-[7px] w-[7px] rounded-full bg-[var(--status-success-fill)]" />
                    Actif
                  </span>
                </div>

                <ProfilSyncRow />

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 px-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                      <Lock className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      <span>Sur cet appareil</span>
                    </div>
                    <div className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)]">
                      Cache local de l&apos;agenda, des notes et des absences.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 py-1 text-[0.8125rem] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    {cacheCleared ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--status-success)]" />
                        <span>Cache local vidé</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                        <span>Vider le cache local</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 5. Informations personnelles (+ Complément) */}
          {normalized &&
            (!isDesktop ? (
              <div className="space-y-4">
                <SegmentedControl
                  ariaLabel="Sections du profil"
                  value={mobileTab}
                  onChange={setMobileTab}
                  options={[
                    { value: "general", label: "Informations générales" },
                    { value: "complement", label: "Complément" },
                  ]}
                />
                {mobileTab === "general" ? (
                  <GeneralInfoCards normalized={normalized} />
                ) : (
                  <ComplementInfoCards normalized={normalized} />
                )}
              </div>
            ) : (
              <>
                <section className="flex gap-6 py-7">
                  <div className="w-[280px] shrink-0">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Informations générales
                    </h2>
                    <p className="mt-1 text-[0.8125rem] leading-[1.5] text-[var(--text-secondary)]">
                      Issues de WebAurion. Pour toute correction, contacte la
                      scolarité.
                    </p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <GeneralInfoCards normalized={normalized} />
                  </div>
                </section>

                <section className="flex gap-6 py-7">
                  <div className="w-[280px] shrink-0">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Complément
                    </h2>
                    <p className="mt-1 text-[0.8125rem] leading-[1.5] text-[var(--text-secondary)]">
                      Baccalauréat, diplôme, responsables légaux et chartes.
                    </p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <ComplementInfoCards normalized={normalized} />
                  </div>
                </section>
              </>
            ))}

          {/* 6. Session / Déconnexion tout en bas */}
          <section
            aria-label="Session"
            className="flex flex-col gap-3 md:flex-row md:gap-6 md:py-7"
          >
            <div className="hidden md:block md:w-[280px] md:shrink-0">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Session
              </h2>
              <p className="mt-0.5 text-[0.8125rem] leading-[1.5] text-[var(--text-secondary)]">
                Ferme ta session sur cet appareil.
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <div className="surface-card overflow-hidden rounded-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                  <div className="hidden min-w-0 flex-1 md:block">
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      Se déconnecter de l&apos;ENT
                    </div>
                    <div className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)]">
                      Supprime le jeton et le cache local sur ce navigateur.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 py-2 text-base font-medium text-[var(--tint-text)] md:min-h-[34px] md:w-auto md:rounded-[8px] md:border md:border-[var(--border-desktop)] md:bg-[var(--bg-surface)] md:px-3.5 md:py-1 md:text-sm md:hover:bg-[var(--status-danger-soft)] cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Se déconnecter</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Brand Footer */}
        <footer className="flex items-center justify-center gap-2 pt-2 pb-4 text-[0.8125rem] text-[var(--text-secondary)]">
          <EntMark size={18} muted />
          <span>ent v{packageJson.version}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span>by</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/isen-logo.webp"
              alt="ISEN"
              width={25}
              height={10}
              className="block h-[10px] w-auto"
            />
          </span>
        </footer>
      </div>

      {subscribeOpen && (
        <CalendarSubscribeModal
          open={subscribeOpen}
          isDemo={isDemo}
          onClose={() => setSubscribeOpen(false)}
        />
      )}
    </AppShell>
  );
}
