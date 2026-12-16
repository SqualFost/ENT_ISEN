"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarPlus,
  Check,
  Copy,
  ExternalLink,
  X,
} from "lucide-react";
import {
  WEBAURION_ICS_BASE_URL,
  buildWebAurionIcsUrls,
  getStoredWebAurionUsername,
} from "@/lib/ics-export";
import { getCacheKey, getCachedEntry } from "@/lib/isen-api";
import { DEMO_PERSONAL_INFORMATIONS } from "@/lib/demo-data";
import type { PersonalInformations } from "@/types/isen";

export function CalendarSubscribeModal({
  open,
  isDemo,
  onClose,
}: {
  open: boolean;
  isDemo: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return <CalendarSubscribeModalContent isDemo={isDemo} onClose={onClose} />;
}

function CalendarSubscribeModalContent({
  isDemo,
  onClose,
}: {
  isDemo: boolean;
  onClose: () => void;
}) {
  const initialSlug = useMemo(() => {
    if (isDemo) {
      return (
        buildWebAurionIcsUrls({
          firstName: DEMO_PERSONAL_INFORMATIONS.firstName,
          lastName: DEMO_PERSONAL_INFORMATIONS.name,
        })?.slug ?? "prenom.nom"
      );
    }
    const info = getCachedEntry<PersonalInformations>(
      getCacheKey("personal_info")
    )?.data;
    const urls = buildWebAurionIcsUrls({
      username: getStoredWebAurionUsername(),
      firstName: info?.firstName,
      lastName: info?.name,
    });
    return urls?.slug ?? "";
  }, [isDemo]);

  const [slug, setSlug] = useState(initialSlug);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const cleanSlug = slug
    .trim()
    .toLowerCase()
    .replace(/\.ics$/i, "")
    .replace(/[^a-z0-9._-]/g, "");

  const httpsUrl = cleanSlug
    ? `${WEBAURION_ICS_BASE_URL}/${cleanSlug}.ics`
    : "";
  const webcalUrl = httpsUrl.replace(/^https:\/\//, "webcal://");
  const googleUrl = webcalUrl
    ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl)}`
    : "";

  const handleCopy = async () => {
    if (!httpsUrl) return;
    try {
      await navigator.clipboard.writeText(httpsUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      className="animate-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-0 sm:items-center sm:p-4 dark:bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="calendar-subscribe-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-[16px] bg-[var(--bg-page)] text-[var(--text-primary)] shadow-2xl sm:max-w-[460px] sm:rounded-[14px] sm:border sm:border-[var(--border-desktop)] sm:bg-[var(--bg-surface)]"
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-[var(--text-tertiary)] sm:hidden"
        />

        <div className="flex items-center justify-between px-4 pt-2 pb-2 sm:border-b sm:border-[var(--border-desktop)] sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2">
            <CalendarPlus className="h-[18px] w-[18px] text-[#E70021]" />
            <h2
              id="calendar-subscribe-title"
              className="text-[17px] font-semibold text-[var(--text-primary)] sm:text-[15px]"
            >
              S&apos;abonner au calendrier
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex min-h-[40px] items-center justify-center px-1 text-[16px] font-semibold text-[var(--tint-text)] sm:min-h-[32px] sm:min-w-[32px] sm:rounded-lg sm:text-[var(--text-secondary)] sm:hover:bg-[var(--bg-fill)] sm:hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span className="sm:hidden">Fermer</span>
            <X className="hidden h-[18px] w-[18px] sm:block" />
          </button>
        </div>

        <div className="noscroll flex-1 space-y-4 overflow-y-auto px-4 pt-2 pb-6 sm:p-5">
          <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
            Abonne-toi directement à ton flux officiel WebAurion : tes cours et
            changements de salles se synchronisent automatiquement dans Apple
            Calendar, Google Calendar ou Outlook.
          </p>

          {isDemo && (
            <div className="rounded-[10px] bg-[var(--status-warning-soft)] px-3.5 py-2.5 text-[13px] text-[var(--status-warning)]">
              En Mode Démo, remplace l&apos;identifiant ci-dessous par ton vrai{" "}
              <code className="font-mono">prenom.nom</code> ISEN pour t&apos;abonner.
            </div>
          )}

          {/* Editable prenom.nom slug */}
          <div className="space-y-1.5">
            <label
              htmlFor="ics-slug-input"
              className="block text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Identifiant WebAurion (<code>prenom.nom</code>)
            </label>
            <input
              id="ics-slug-input"
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="prenom.nom"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="h-[40px] w-full rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 font-mono text-[13px] text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none sm:bg-[var(--bg-elevated)]"
            />
            {httpsUrl && (
              <p className="truncate font-mono text-[11px] text-[var(--text-tertiary)]">
                {httpsUrl}
              </p>
            )}
          </div>

          {/* 1-click subscribe buttons */}
          <div className="flex flex-col gap-2">
            <a
              href={webcalUrl || undefined}
              aria-disabled={!webcalUrl}
              className={`flex h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#E70021] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] ${
                !webcalUrl ? "pointer-events-none opacity-50" : ""
              }`}
            >
              <CalendarPlus className="h-4 w-4" />
              <span>S&apos;abonner (Apple Calendar / Outlook)</span>
            </a>

            <a
              href={googleUrl || undefined}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!googleUrl}
              className={`flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-4 text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] sm:bg-[var(--bg-elevated)] ${
                !googleUrl ? "pointer-events-none opacity-50" : ""
              }`}
            >
              <ExternalLink className="h-4 w-4" />
              <span>Ouvrir dans Google Calendar</span>
            </a>

            <button
              type="button"
              onClick={handleCopy}
              disabled={!httpsUrl}
              className="flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-4 text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] disabled:opacity-50 sm:bg-[var(--bg-elevated)] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[var(--status-success)]" />
                  <span className="text-[var(--status-success)]">
                    Lien .ics copié !
                  </span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copier le lien .ics</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
