"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Sun,
  Moon,
  Monitor,
  Trash2,
  LogOut,
  AlertCircle,
  RefreshCw,
  Check,
  RotateCcw,
  Download,
  Lock,
  Info,
} from "lucide-react";
import { AppShell, useShellActions } from "@/components/layout/AppShell";
import { EntMark, UserAvatar } from "@/components/ui/BrandLogo";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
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
import {
  DEMO_NOTATIONS,
  DEMO_PERSONAL_INFORMATIONS,
  getDemoAgenda,
} from "@/lib/demo-data";
import { parseScheduleEvents } from "@/lib/agenda-parser";
import { downloadIcsFile } from "@/lib/ics-export";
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
import {
  normalizePersonalInformations,
  type NormalizedAddress,
} from "@/lib/personal-info-parser";
import type {
  Notation,
  PersonalInformations,
  ScheduleEvent,
} from "@/types/isen";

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
      <span className="inline-flex items-center rounded-full bg-[var(--bg-fill)] px-2.5 py-0.5 text-[12px] font-medium text-[var(--text-secondary)]">
        Non transmis
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
        value
          ? "bg-[var(--status-success-soft)] text-[var(--status-success)]"
          : "bg-[var(--status-danger-soft)] text-[var(--tint-text)]"
      }`}
    >
      {value ? trueLabel : falseLabel}
    </span>
  );
}

function KeyValueRow({
  label,
  value,
  mono = false,
  isFirst = false,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
  isFirst?: boolean;
}) {
  const display = value && value.trim() ? value.trim() : "—";
  return (
    <div
      className={`flex flex-col gap-0.5 px-4 py-3 text-[14px] sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 ${
        isFirst ? "" : "border-t border-[var(--border-subtle)]/70"
      }`}
    >
      <dt className="shrink-0 text-[13px] text-[var(--text-secondary)] sm:w-[210px] sm:text-[14px]">
        {label}
      </dt>
      <dd
        className={`font-medium text-[var(--text-primary)] [overflow-wrap:anywhere] sm:text-right ${
          mono ? "tabular-nums" : ""
        }`}
      >
        {display}
      </dd>
    </div>
  );
}

function MultiValueRow({
  label,
  values,
  mono = false,
  isFirst = false,
}: {
  label: string;
  values: string[];
  mono?: boolean;
  isFirst?: boolean;
}) {
  const cleanValues = values.map((v) => v.trim()).filter(Boolean);
  return (
    <div
      className={`flex flex-col gap-0.5 px-4 py-3 text-[14px] sm:flex-row sm:items-start sm:justify-between sm:gap-4 ${
        isFirst ? "" : "border-t border-[var(--border-subtle)]/70"
      }`}
    >
      <dt className="shrink-0 text-[13px] text-[var(--text-secondary)] sm:w-[210px] sm:text-[14px]">
        {label}
      </dt>
      <dd
        className={`space-y-0.5 font-medium text-[var(--text-primary)] [overflow-wrap:anywhere] sm:text-right ${
          mono ? "tabular-nums" : ""
        }`}
      >
        {cleanValues.length > 0 ? (
          cleanValues.map((val, idx) => <div key={`${val}-${idx}`}>{val}</div>)
        ) : (
          <span className="text-[var(--text-tertiary)]">—</span>
        )}
      </dd>
    </div>
  );
}

function AddressListCard({
  title,
  address,
}: {
  title: string;
  address: NormalizedAddress;
}) {
  return (
    <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
      <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
        {title}
      </div>
      <dl>
        <KeyValueRow label="Titre" value={address.title} isFirst />
        <KeyValueRow label="Nom et prénom" value={address.name} />
        <KeyValueRow label="Rue (ligne 1)" value={address.streetAddressLine1} />
        <KeyValueRow label="Rue (ligne 2)" value={address.streetAddressLine2} />
        {address.streetAddressLine3 && (
          <KeyValueRow
            label="Rue (ligne 3)"
            value={address.streetAddressLine3}
          />
        )}
        <KeyValueRow
          label="Code postal ville"
          value={address.postalCodeCity}
          mono
        />
        <KeyValueRow label="Pays" value={address.country} />
      </dl>
    </div>
  );
}

function ThemeSegmentedButtons({
  theme,
  onSelect,
}: {
  theme: Theme;
  onSelect: (t: Theme) => void;
}) {
  const options = [
    { value: "light" as const, label: "Clair", icon: Sun },
    { value: "dark" as const, label: "Sombre", icon: Moon },
    { value: "system" as const, label: "Système", icon: Monitor },
  ];
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === theme)
  );

  return (
    <div className="relative grid w-full grid-cols-3 rounded-[9px] bg-[var(--bg-fill)] p-[2px] sm:w-[276px]">
      <span
        aria-hidden="true"
        style={{
          width: "calc((100% - 4px) / 3)",
          transform: `translateX(${activeIdx * 100}%)`,
          transition: "transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)",
        }}
        className="pointer-events-none absolute top-[2px] bottom-[2px] left-[2px] rounded-[7px] bg-white shadow-[0_3px_8px_rgba(0,0,0,0.12),0_1px_1px_rgba(0,0,0,0.04)] dark:bg-[#636366]"
      />
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = theme === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(opt.value)}
            className={`relative z-10 flex h-8 items-center justify-center gap-1.5 rounded-[7px] px-2 text-[13px] transition-colors cursor-pointer ${
              active
                ? "font-semibold text-[var(--text-primary)]"
                : "font-medium text-[var(--text-primary)]/80 hover:text-[var(--text-primary)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function ProfilSyncRow() {
  const { triggerRefresh, isRefreshing, lastSyncLabel } = useShellActions();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-medium text-[var(--text-primary)]">
          Sync WebAurion
        </div>
        <div className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
          {lastSyncLabel}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--status-success)]">
          <span className="h-[7px] w-[7px] rounded-full bg-[var(--status-success-fill)]" />
          OK
        </span>
        <button
          type="button"
          onClick={() => void triggerRefresh()}
          disabled={isRefreshing}
          className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
          />
          <span>Synchroniser</span>
        </button>
      </div>
    </div>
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
              if (!cancelled && changed) setFetchedInfo(data);
            },
            onRevalidateError: (err) => {
              if (!cancelled) handleAuthError(err);
            },
          }
        );
        if (!cancelled) {
          if (!cached) setFetchedInfo(res.data);
          if (res.isRevalidating && res.revalidationPromise) {
            setIsRevalidating(true);
            void res.revalidationPromise.finally(() => {
              if (!cancelled) setIsRevalidating(false);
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
        if (!cancelled) setIsFetching(false);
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
      if (cached) setFetchedNotations(cached.data);
      try {
        const res = await fetchWithSWR(
          cacheKey,
          CACHE_TTL.NOTATIONS,
          () => isenApi.getNotations(token),
          {
            onRevalidate: ({ data, changed }) => {
              if (!cancelled && changed) setFetchedNotations(data);
            },
            onRevalidateError: (err) => {
              if (!cancelled) handleAuthError(err);
            },
          }
        );
        if (!cancelled && !cached) setFetchedNotations(res.data);
      } catch (err) {
        if (!cached) handleAuthError(err);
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

  const handleExportAgendaIcs = () => {
    let rawEvents: ScheduleEvent[] = [];
    if (isDemo) {
      rawEvents = getDemoAgenda();
    } else if (typeof window !== "undefined") {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key || !key.includes("agenda_")) continue;
        const entry = getCachedEntry<ScheduleEvent[]>(key);
        if (entry && Array.isArray(entry.data)) {
          rawEvents.push(...entry.data);
        }
      }
    }
    const parsed = parseScheduleEvents(rawEvents);
    if (parsed.length > 0) {
      downloadIcsFile(parsed, "ent-isen-emploi-du-temps.ics");
    }
  };

  const handleLogout = () => {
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

  const renderGeneralContent = () => {
    if (!normalized) return null;
    return (
      <div className="space-y-4">
        <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
          <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
            Identité
          </div>
          <dl>
            <KeyValueRow
              label="Titre"
              value={normalized.identity.title}
              isFirst
            />
            <KeyValueRow label="Nom" value={normalized.identity.name} />
            <KeyValueRow label="Prénom" value={normalized.identity.firstName} />
            <KeyValueRow
              label="Autres prénoms"
              value={normalized.identity.middleNames}
            />
            <KeyValueRow label="Sexe" value={normalized.identity.sex} />
            <KeyValueRow
              label="Date de naissance"
              value={normalized.identity.birthDate}
              mono
            />
            <KeyValueRow
              label="Code postal ville naissance"
              value={normalized.identity.birthPlace}
              mono
            />
            <KeyValueRow
              label="Nationalité"
              value={normalized.identity.nationality}
            />
            {normalized.identity.birthCountry && (
              <KeyValueRow
                label="Pays de naissance"
                value={normalized.identity.birthCountry}
              />
            )}
          </dl>
        </div>

        <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
          <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
            Coordonnées
          </div>
          <dl>
            <MultiValueRow
              label="Téléphone personnel"
              values={normalized.contacts.personalPhones}
              mono
              isFirst
            />
            <MultiValueRow
              label="Téléphone parents"
              values={normalized.contacts.parentsPhones}
              mono
            />
            <MultiValueRow
              label="Email pour les bulletins"
              values={normalized.contacts.reportSendingEmails}
            />
            <MultiValueRow
              label="Email parents"
              values={normalized.contacts.parentsEmails}
            />
            <MultiValueRow
              label="Email personnel"
              values={normalized.contacts.personalEmails}
            />
          </dl>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AddressListCard
            title="Adresse personnelle"
            address={normalized.addresses.personal}
          />
          <AddressListCard
            title="Adresse parents"
            address={normalized.addresses.parents}
          />
          <AddressListCard
            title="Adresse d'envoi du bulletin"
            address={normalized.addresses.reportSending}
          />
          <AddressListCard
            title="Adresse de facturation"
            address={normalized.addresses.billing}
          />
        </div>
      </div>
    );
  };

  const renderComplementContent = () => {
    if (!normalized) return null;
    return (
      <div className="space-y-4">
        {normalized.isComplementTruncatedByApi && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[12px] bg-[var(--isen-sky-soft)] px-4 py-3 text-[13px] text-[var(--text-primary)]"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--isen-sky)]" />
            <span>
              L&apos;API WebAurion ne transmet actuellement qu&apos;une partie
              des champs de l&apos;onglet Complément. Seuls les champs reçus
              sont affichés.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
            <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
              Baccalauréat
            </div>
            <dl>
              <KeyValueRow
                label="Année d'obtention"
                value={normalized.bac.year}
                mono
                isFirst
              />
              <KeyValueRow label="Série du BAC" value={normalized.bac.type} />
              {normalized.bac.otherTypeDetail && (
                <KeyValueRow
                  label="Détail autre série"
                  value={normalized.bac.otherTypeDetail}
                />
              )}
              {normalized.bac.spe1 && (
                <KeyValueRow
                  label="Spécialité 1"
                  value={normalized.bac.spe1}
                />
              )}
              {normalized.bac.spe2 && (
                <KeyValueRow
                  label="Spécialité 2"
                  value={normalized.bac.spe2}
                />
              )}
              {normalized.bac.abandonedSpe && (
                <KeyValueRow
                  label="Spécialité abandonnée"
                  value={normalized.bac.abandonedSpe}
                />
              )}
              {normalized.bac.note && (
                <KeyValueRow
                  label="Moyenne du BAC"
                  value={normalized.bac.note}
                  mono
                />
              )}
              {normalized.bac.merit && (
                <KeyValueRow
                  label="Mention"
                  value={normalized.bac.merit}
                />
              )}
              {normalized.bac.academy && (
                <KeyValueRow
                  label="Académie"
                  value={normalized.bac.academy}
                />
              )}
              {normalized.bac.school && (
                <KeyValueRow
                  label="Établissement"
                  value={normalized.bac.school}
                />
              )}
              {normalized.bac.schoolCode && (
                <KeyValueRow
                  label="Code établissement"
                  value={normalized.bac.schoolCode}
                  mono
                />
              )}
            </dl>
          </div>

          <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
            <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
              Dernier diplôme obtenu
            </div>
            <dl>
              <KeyValueRow
                label="Type du dernier diplôme"
                value={normalized.lastDiploma.type}
                isFirst
              />
              {(normalized.lastDiploma.school ||
                !normalized.isComplementTruncatedByApi) && (
                <KeyValueRow
                  label="Établissement"
                  value={normalized.lastDiploma.school}
                />
              )}
              {(normalized.lastDiploma.schoolCode ||
                !normalized.isComplementTruncatedByApi) && (
                <KeyValueRow
                  label="Code établissement"
                  value={normalized.lastDiploma.schoolCode}
                  mono
                />
              )}
            </dl>
          </div>

          <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
            <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
              Responsables légaux
            </div>
            <dl>
              <KeyValueRow
                label="NOM du père"
                value={normalized.parents.father.name}
                isFirst
              />
              <KeyValueRow
                label="Prénom du père"
                value={normalized.parents.father.firstName}
              />
              <KeyValueRow
                label="Profession du père"
                value={normalized.parents.father.occupation}
              />
              <KeyValueRow
                label="NOM de la mère"
                value={normalized.parents.mother.name}
              />
              <KeyValueRow
                label="Prénom de la mère"
                value={normalized.parents.mother.firstName}
              />
              <KeyValueRow
                label="Profession de la mère"
                value={normalized.parents.mother.occupation}
              />
            </dl>
          </div>

          <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
            <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
              Autorisations &amp; Chartes
            </div>
            <div className="divide-y divide-[var(--border-subtle)]/70">
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  Droit à l&apos;image (promotion de l&apos;école)
                </span>
                <BooleanBadge
                  value={normalized.authorizations.personalImage}
                  trueLabel="Accepte"
                  falseLabel="Refuse"
                />
              </div>
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  Règlement intérieur
                </span>
                <BooleanBadge value={normalized.authorizations.globalRules} />
              </div>
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-[14px]">
                <span className="text-[13px] text-[var(--text-secondary)]">
                  Charte vie étudiante
                </span>
                <BooleanBadge
                  value={normalized.authorizations.studentLifeCharter}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <AppShell title="Profil" isRefreshing={isRevalidating}>
      <div className="mx-auto max-w-[1040px] space-y-6">
        {/* Header */}
        <header className="px-1 md:px-0">
          <h1 className="text-[34px] font-bold leading-[1.15] tracking-[0.01em] text-[var(--text-primary)] md:text-[28px] md:tracking-[-0.01em]">
            Profil
          </h1>
          <p className="mt-1 hidden text-[14px] text-[var(--text-secondary)] md:block">
            Synchronisé depuis WebAurion à chaque connexion.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-3 rounded-[14px] bg-[var(--status-danger-soft)] p-4 text-[14px] text-[var(--status-danger)] sm:flex-row sm:items-center"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-[10px] bg-[#E70021] px-4 py-2 text-[13px] font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          </div>
        )}

        {/* Identity Banner Card */}
        {isFetching && !normalized ? (
          <div className="h-28 animate-pulse rounded-[12px] bg-[var(--bg-surface)]" />
        ) : (
          <section className="surface-card overflow-hidden rounded-[12px]">
            <div className="flex flex-wrap items-center gap-4 p-4 md:p-5">
              <UserAvatar size={64} />
              <div className="min-w-[200px] flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-[22px] font-semibold text-[var(--text-primary)] md:text-[24px] md:font-bold [overflow-wrap:anywhere]">
                    {fullName}
                  </h2>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--status-success-soft)] px-2.5 py-0.5 text-[12px] font-semibold text-[var(--status-success)]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-success-fill)]" />
                    Actif
                  </span>
                </div>
                <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">
                  {activeSelection.year}, {activeSelection.major}
                </p>
                {normalized?.contacts.personalEmails[0] && (
                  <p className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)]">
                    {normalized.contacts.personalEmails[0]}
                  </p>
                )}
              </div>

              <div className="hidden gap-7 text-[13px] text-[var(--text-secondary)] md:flex">
                <div>
                  <div>Année</div>
                  <div className="mt-0.5 text-[14px] font-semibold text-[var(--text-primary)]">
                    {activeSelection.year}
                  </div>
                </div>
                <div>
                  <div>Semestre actif</div>
                  <div className="mt-0.5 text-[14px] font-semibold text-[var(--text-primary)]">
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
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)] md:text-[14px]">
                Cursus académique
              </h2>
              <p className="mt-0.5 text-[13px] leading-[1.5] text-[var(--text-secondary)]">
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
                      className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Année
                    </label>
                    <select
                      id="select-year"
                      value={activeSelection.year}
                      onChange={(e) => handleYearChange(e.target.value)}
                      className="h-[40px] w-full rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none cursor-pointer"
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
                      className="mb-1.5 block text-[13px] font-medium text-[var(--text-secondary)]"
                    >
                      Cursus
                    </label>
                    <select
                      id="select-major"
                      value={activeSelection.major}
                      onChange={(e) => handleMajorChange(e.target.value)}
                      className="h-[40px] w-full rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-3 text-[14px] font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none cursor-pointer"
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
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--status-success-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--status-success)]">
                        <Check className="h-3.5 w-3.5" />
                        <span>Enregistré</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResetCursus}
                        className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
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

          {/* 2. Personal Info: Mobile Tabs (< md) vs Desktop Stacked (>= md) */}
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
                {mobileTab === "general"
                  ? renderGeneralContent()
                  : renderComplementContent()}
              </div>
            ) : (
              <>
                <section className="flex gap-6 py-7">
                  <div className="w-[280px] shrink-0">
                    <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                      Informations générales
                    </h2>
                    <p className="mt-1 text-[13px] leading-[1.5] text-[var(--text-secondary)]">
                      Issues de WebAurion. Pour toute correction, contacte la
                      scolarité.
                    </p>
                  </div>
                  <div className="min-w-0 flex-1">{renderGeneralContent()}</div>
                </section>

                <section className="flex gap-6 py-7">
                  <div className="w-[280px] shrink-0">
                    <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                      Complément
                    </h2>
                    <p className="mt-1 text-[13px] leading-[1.5] text-[var(--text-secondary)]">
                      Baccalauréat, diplôme, responsables légaux et chartes.
                    </p>
                  </div>
                  <div className="min-w-0 flex-1">
                    {renderComplementContent()}
                  </div>
                </section>
              </>
            ))}

          {/* 3. Préférences (Apparence + Calendrier .ics) */}
          <section
            aria-label="Préférences"
            className="flex flex-col gap-3 md:flex-row md:gap-6 md:py-7"
          >
            <div className="px-2 md:w-[280px] md:shrink-0 md:px-0">
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)] md:text-[14px]">
                Préférences
              </h2>
              <p className="mt-0.5 text-[13px] leading-[1.5] text-[var(--text-secondary)]">
                Enregistrées localement sur cet appareil.
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <div className="surface-card overflow-hidden rounded-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-[180px] flex-1">
                    <div className="text-[14px] font-medium text-[var(--text-primary)]">
                      Apparence
                    </div>
                    <div className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                      Mode clair, sombre ou selon le système.
                    </div>
                  </div>
                  <ThemeSegmentedButtons theme={theme} onSelect={setTheme} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 px-4 py-3.5">
                  <div className="min-w-[180px] flex-1">
                    <div className="text-[14px] font-medium text-[var(--text-primary)]">
                      Exporter l&apos;emploi du temps
                    </div>
                    <div className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                      Télécharge tes cours au format .ics (Apple, Google,
                      Outlook).
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportAgendaIcs}
                    className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Télécharger .ics</span>
                  </button>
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
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)] md:text-[14px]">
                Synchronisation &amp; Données
              </h2>
              <p className="mt-0.5 text-[13px] leading-[1.5] text-[var(--text-secondary)]">
                Application 100 % autonome. Ton mot de passe n&apos;est jamais
                conservé.
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <div className="surface-card overflow-hidden rounded-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-medium text-[var(--text-primary)]">
                      Cache SWR
                    </div>
                    <div className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                      Données servies depuis le cache local puis revalidées.
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--status-success)]">
                    <span className="h-[7px] w-[7px] rounded-full bg-[var(--status-success-fill)]" />
                    Actif
                  </span>
                </div>

                <ProfilSyncRow />

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 px-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[14px] font-medium text-[var(--text-primary)]">
                      <Lock className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      <span>Sur cet appareil</span>
                    </div>
                    <div className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                      Cache local de l&apos;agenda, des notes et des absences.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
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

          {/* 5. Session / Déconnexion */}
          <section
            aria-label="Session"
            className="flex flex-col gap-3 md:flex-row md:gap-6 md:py-7"
          >
            <div className="hidden md:block md:w-[280px] md:shrink-0">
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Session
              </h2>
              <p className="mt-0.5 text-[13px] leading-[1.5] text-[var(--text-secondary)]">
                Ferme ta session sur cet appareil.
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <div className="surface-card overflow-hidden rounded-[12px]">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                  <div className="hidden min-w-0 flex-1 md:block">
                    <div className="text-[14px] font-medium text-[var(--text-primary)]">
                      Se déconnecter de l&apos;ENT
                    </div>
                    <div className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                      Supprime le jeton et le cache local sur ce navigateur.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex h-[44px] w-full items-center justify-center gap-2 text-[16px] font-medium text-[var(--tint-text)] md:h-[34px] md:w-auto md:rounded-[8px] md:border md:border-[var(--border-desktop)] md:bg-[var(--bg-surface)] md:px-3.5 md:text-[14px] md:hover:bg-[var(--status-danger-soft)] cursor-pointer"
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
        <footer className="flex items-center justify-center gap-2 pt-2 pb-4 text-[13px] text-[var(--text-secondary)]">
          <EntMark size={18} muted />
          <span>ent 5.0</span>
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
    </AppShell>
  );
}
