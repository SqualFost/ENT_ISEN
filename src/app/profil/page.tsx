"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Mail,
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
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useAuth } from "@/context/AuthContext";
import { useTheme, type Theme } from "@/context/ThemeContext";
import {
  CACHE_TTL,
  IsenApiError,
  clearAllCache,
  fetchWithCache,
  getCacheKey,
  isenApi,
} from "@/lib/isen-api";
import { DEMO_PERSONAL_INFORMATIONS } from "@/lib/demo-data";
import type { Address, PersonalInformations } from "@/types/isen";

function formatAddressLines(addr?: Address): string[] {
  if (!addr) return [];
  return [
    addr.name,
    addr.streetAddressLine1,
    addr.streetAddressLine2,
    addr.streetAddressLine3,
    addr.postalCodeCity,
    addr.country,
  ].filter((line) => Boolean(line && line.trim()));
}

function BooleanBadge({ value }: { value: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
        value
          ? "bg-emerald-500/12 text-[#1f8f4e] dark:text-[#34c774]"
          : "bg-red-500/12 text-[#dc3545] dark:text-[#ff5c6c]"
      }`}
    >
      {value ? "Oui" : "Non"}
    </span>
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
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [cacheCleared, setCacheCleared] = useState(false);

  useEffect(() => {
    if (isLoading || !isAuthenticated || isDemo || !token) return;

    let cancelled = false;
    const load = async () => {
      setIsFetching(true);
      setError(null);
      try {
        const res = await fetchWithCache(
          getCacheKey("personal_info"),
          CACHE_TTL.PERSONAL_INFO,
          () => isenApi.getPersonalInformations(token)
        );
        if (!cancelled) {
          setFetchedInfo(res.data);
        }
      } catch (err) {
        if (handleAuthError(err)) return;
        if (!cancelled) {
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

  const info = useMemo(
    () => (isDemo ? DEMO_PERSONAL_INFORMATIONS : fetchedInfo),
    [isDemo, fetchedInfo]
  );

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
    <AppShell title="Profil">
      <div className="space-y-6">
        {error && (
          <div
            role="alert"
            className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0 text-[#e70021]" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-[#e70021] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b4001a] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          </div>
        )}

        {/* Identity Header */}
        {isFetching && !info ? (
          <div className="h-28 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
        ) : info ? (
          <section className="flex flex-col gap-4 rounded-2xl bg-[#26264c] p-5 text-white shadow-md sm:flex-row sm:items-center dark:bg-[#14162b] sm:p-6">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#e70021] font-display text-xl font-bold text-white shadow-sm">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl font-bold text-white">
                {[info.title, info.firstName, info.middleNames, info.name]
                  .filter(Boolean)
                  .join(" ")}
              </h2>
              {info.personalEmail && (
                <p className="mt-0.5 truncate text-sm text-[#80b8d3]">
                  {info.personalEmail}
                </p>
              )}
              <p className="mt-1 text-xs text-white/75">
                {[
                  info.birthDate ? `Né(e) le ${info.birthDate}` : "",
                  info.birthPlace ? `à ${info.birthPlace}` : "",
                  info.nationality ? `· Nationalité ${info.nationality}` : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            </div>
          </section>
        ) : null}

        {/* App Preferences & Actions */}
        <section
          aria-label="Préférences et session"
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-5"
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
                    className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? "border-[#26264c] bg-[#26264c] text-white dark:border-[#e70021] dark:bg-[#e70021]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--border-subtle)]/40"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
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
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--border-subtle)]/40 cursor-pointer"
            >
              {cacheCleared ? (
                <>
                  <Check className="h-4 w-4 text-[#1f8f4e] dark:text-[#34c774]" />
                  <span>Cache local vidé</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 text-[var(--text-secondary)]" />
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

        {/* Personal Info Sections */}
        {info && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Contacts */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#e70021]" />
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Coordonnées
                </h3>
              </div>
              <dl className="space-y-2.5 text-sm">
                <div>
                  <dt className="text-xs text-[var(--text-secondary)]">
                    Téléphone personnel
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {info.personalPhone || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--text-secondary)]">
                    Email personnel
                  </dt>
                  <dd className="flex items-center gap-1.5 font-medium break-all">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                    {info.personalEmail || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--text-secondary)]">
                    Téléphone parents
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {info.parentsPhone || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--text-secondary)]">
                    Email parents / bulletins
                  </dt>
                  <dd className="font-medium break-all">
                    {info.parentsEmail || info.reportSendingEmail || "—"}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Baccalauréat */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-[#80b8d3]" />
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Baccalauréat &amp; Diplôme
                </h3>
              </div>
              <dl className="space-y-2.5 text-sm">
                <div>
                  <dt className="text-xs text-[var(--text-secondary)]">
                    Série / Type
                  </dt>
                  <dd className="font-medium">
                    {[info.bac?.type, info.bac?.year].filter(Boolean).join(" · ") ||
                      "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--text-secondary)]">
                    Mention &amp; Note
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {[info.bac?.merit, info.bac?.note ? `${info.bac.note}/20` : ""]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--text-secondary)]">
                    Établissement &amp; Académie
                  </dt>
                  <dd className="font-medium">
                    {[info.bac?.school, info.bac?.academy]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </dd>
                </div>
                {info.lastCertificate && (
                  <div>
                    <dt className="text-xs text-[var(--text-secondary)]">
                      Dernier diplôme
                    </dt>
                    <dd className="font-medium">{info.lastCertificate}</dd>
                  </div>
                )}
              </dl>
            </section>

            {/* Addresses */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#e70021]" />
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Adresses
                </h3>
              </div>
              <div className="space-y-3 text-sm">
                {[
                  { label: "Adresse personnelle", addr: info.personalAddress },
                  { label: "Adresse parents", addr: info.parentsAddress },
                  { label: "Adresse facturation", addr: info.billingAddress },
                ].map((item) => {
                  const lines = formatAddressLines(item.addr);
                  return (
                    <div key={item.label}>
                      <p className="text-xs font-medium text-[var(--text-secondary)]">
                        {item.label}
                      </p>
                      {lines.length > 0 ? (
                        <p className="mt-0.5 text-[var(--text-primary)]">
                          {lines.join(", ")}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-[var(--text-secondary)]">—</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Parents & Authorizations */}
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#80b8d3]" />
                  <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                    Responsables légaux
                  </h3>
                </div>
                <dl className="grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-[var(--text-secondary)]">Père</dt>
                    <dd className="font-medium">
                      {[info.father?.firstName, info.father?.name]
                        .filter(Boolean)
                        .join(" ") || "—"}
                    </dd>
                    {info.father?.occupation && (
                      <dd className="text-xs text-[var(--text-secondary)]">
                        {info.father.occupation}
                      </dd>
                    )}
                  </div>
                  <div>
                    <dt className="text-xs text-[var(--text-secondary)]">Mère</dt>
                    <dd className="font-medium">
                      {[info.mother?.firstName, info.mother?.name]
                        .filter(Boolean)
                        .join(" ") || "—"}
                    </dd>
                    {info.mother?.occupation && (
                      <dd className="text-xs text-[var(--text-secondary)]">
                        {info.mother.occupation}
                      </dd>
                    )}
                  </div>
                </dl>
              </div>

              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#1f8f4e] dark:text-[#34c774]" />
                  <h4 className="font-display text-sm font-bold text-[var(--text-primary)]">
                    Autorisations &amp; Chartes
                  </h4>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">
                      Règlement intérieur
                    </span>
                    <BooleanBadge value={info.haveAcknowledgeGlobalRules} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">
                      Charte vie étudiante
                    </span>
                    <BooleanBadge
                      value={info.haveAcknowledgeStudentLifeCharter}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">
                      Droit à l&apos;image
                    </span>
                    <BooleanBadge value={info.canIsenUsePersonalImage} />
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
