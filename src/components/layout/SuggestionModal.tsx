"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Send,
  X,
} from "lucide-react";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

export type FeedbackKind = "suggestion" | "bug";

const PAGE_OPTIONS = [
  "Accueil",
  "Agenda",
  "Notes & Simulateur",
  "Annales",
  "Absences",
  "Profil",
  "Connexion",
  "Autre",
];

function pathnameToPageLabel(pathname?: string): string {
  if (!pathname) return "Accueil";
  if (pathname.startsWith("/agenda")) return "Agenda";
  if (pathname.startsWith("/notes")) return "Notes & Simulateur";
  if (pathname.startsWith("/annales")) return "Annales";
  if (pathname.startsWith("/absences")) return "Absences";
  if (pathname.startsWith("/profil")) return "Profil";
  if (pathname.startsWith("/login")) return "Connexion";
  return "Accueil";
}

function detectDeviceSummary(): string {
  if (typeof navigator === "undefined") return "";
  const ua = navigator.userAgent;
  const os = /iPhone|iPad|iPod/i.test(ua)
    ? "iOS"
    : /Android/i.test(ua)
      ? "Android"
      : /Mac OS X/i.test(ua)
        ? "macOS"
        : /Windows/i.test(ua)
          ? "Windows"
          : /Linux/i.test(ua)
            ? "Linux"
            : "";
  const browser = /Edg\//i.test(ua)
    ? "Edge"
    : /Chrome\//i.test(ua) && !/Chromium/i.test(ua)
      ? "Chrome"
      : /Firefox\//i.test(ua)
        ? "Firefox"
        : /Safari\//i.test(ua)
          ? "Safari"
          : "";
  return [os, browser].filter(Boolean).join(" · ");
}

export function SuggestionModal({
  open,
  initialKind = "suggestion",
  currentPathname,
  onClose,
}: {
  open: boolean;
  initialKind?: FeedbackKind;
  currentPathname?: string;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <SuggestionModalContent
      key={`${initialKind}-${currentPathname ?? ""}`}
      initialKind={initialKind}
      currentPathname={currentPathname}
      onClose={onClose}
    />
  );
}

function SuggestionModalContent({
  initialKind,
  currentPathname,
  onClose,
}: {
  initialKind: FeedbackKind;
  currentPathname?: string;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<FeedbackKind>(initialKind);
  const [page, setPage] = useState<string>(() =>
    pathnameToPageLabel(currentPathname)
  );
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [isSending, setIsSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messageError, setMessageError] = useState<string | null>(null);
  const messageRef = useRef<HTMLTextAreaElement | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 4) {
      setError(null);
      setMessageError("Merci d'écrire au moins quelques mots avant d'envoyer.");
      messageRef.current?.focus();
      return;
    }

    setMessageError(null);
    setError(null);
    setIsSending(true);
    try {
      const res = await fetch("/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          page,
          message: trimmed,
          contact: contact.trim(),
          device: detectDeviceSummary(),
          website,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(
          data.error || "Impossible d'envoyer ton retour pour le moment."
        );
        return;
      }
      setSent(true);
    } catch {
      setError("Erreur réseau. Vérifie ta connexion et réessaie.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <ModalDialog
      onClose={onClose}
      disableClose={isSending}
      ariaLabelledBy="suggestion-modal-title"
      panelClassName="relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[16px] bg-[var(--bg-page)] text-[var(--text-primary)] shadow-2xl sm:max-w-[460px] sm:rounded-[14px] sm:border sm:border-[var(--border-desktop)] sm:bg-[var(--bg-surface)]"
    >
        {/* Mobile Grab Handle */}
        <div
          aria-hidden="true"
          className="mx-auto mt-2 h-[5px] w-9 rounded-full bg-[var(--text-tertiary)] sm:hidden"
        />

        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-2 pb-2 sm:border-b sm:border-[var(--border-desktop)] sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2">
            {kind === "bug" ? (
              <Bug className="h-[18px] w-[18px] text-[#E70021]" />
            ) : (
              <MessageSquarePlus className="h-[18px] w-[18px] text-[#E70021]" />
            )}
            <h2
              id="suggestion-modal-title"
              className="text-[1.0625rem] font-semibold text-[var(--text-primary)] sm:text-[0.9375rem]"
            >
              Suggestions &amp; Retours
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex min-h-[40px] items-center justify-center px-1 text-[1rem] font-semibold text-[var(--tint-text)] sm:min-h-[32px] sm:min-w-[32px] sm:rounded-lg sm:text-[var(--text-secondary)] sm:hover:bg-[var(--bg-fill)] sm:hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span className="sm:hidden">Fermer</span>
            <X className="hidden h-[18px] w-[18px] sm:block" />
          </button>
        </div>

        {/* Body */}
        <div className="noscroll flex-1 overflow-y-auto px-4 pt-2 pb-6 sm:p-5">
          {sent ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--status-success-soft)] text-[var(--status-success)]">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <h3 className="text-[1.125rem] font-semibold text-[var(--text-primary)]">
                Merci pour ton retour !
              </h3>
              <p className="max-w-[320px] text-[0.875rem] leading-relaxed text-[var(--text-secondary)]">
                Ton message a bien été transmis directement à l&apos;équipe de
                l&apos;ENT.
              </p>
              <div className="mt-2 flex w-full flex-col gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex min-h-[42px] w-full items-center justify-center rounded-[10px] bg-[#E70021] text-[0.875rem] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] cursor-pointer"
                >
                  Fermer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setMessage("");
                    setError(null);
                    setMessageError(null);
                  }}
                  className="min-h-[38px] text-[0.8125rem] font-medium text-[var(--tint-text)] hover:underline cursor-pointer"
                >
                  Envoyer un autre retour
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Hidden honeypot field against bots */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="hidden"
              />

              <SegmentedControl
                variant="group"
                ariaLabel="Type de retour"
                value={kind}
                onChange={setKind}
                options={[
                  { value: "suggestion", label: "Suggestion" },
                  { value: "bug", label: "Signaler un bug" },
                ]}
              />

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[10px] bg-[var(--status-danger-soft)] px-3.5 py-2.5 text-[0.8125rem] text-[var(--status-danger)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="suggestion-page-select"
                  className="block text-[0.8125rem] font-medium text-[var(--text-secondary)]"
                >
                  Page concernée
                </label>
                <select
                  id="suggestion-page-select"
                  value={page}
                  onChange={(e) => setPage(e.target.value)}
                  disabled={isSending}
                  className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[0.875rem] font-medium text-[var(--text-primary)] focus:border-[#E70021] focus:outline-none sm:bg-[var(--bg-elevated)] cursor-pointer"
                >
                  {PAGE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <label
                    htmlFor="suggestion-message"
                    className="block text-[0.8125rem] font-medium text-[var(--text-secondary)]"
                  >
                    {kind === "bug"
                      ? "Décris le problème rencontré"
                      : "Décris ton idée ou amélioration"}
                  </label>
                  <span className="tabular-nums text-[0.75rem] text-[var(--text-tertiary)]">
                    {message.length}/2000
                  </span>
                </div>
                <textarea
                  ref={messageRef}
                  id="suggestion-message"
                  rows={4}
                  required
                  minLength={4}
                  maxLength={2000}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    if (messageError) setMessageError(null);
                  }}
                  disabled={isSending}
                  aria-invalid={messageError ? true : undefined}
                  aria-describedby={
                    messageError ? "suggestion-message-error" : undefined
                  }
                  placeholder={
                    kind === "bug"
                      ? "Ex. Sur l'agenda mobile, quand je glisse vers..."
                      : "Ex. Ce serait top de pouvoir..."
                  }
                  className={`min-h-[104px] w-full resize-y [field-sizing:content] rounded-[10px] border bg-[var(--bg-surface)] p-3 text-[0.875rem] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none sm:bg-[var(--bg-elevated)] ${
                    messageError
                      ? "border-[var(--status-danger)]"
                      : "border-[var(--border-desktop)]"
                  }`}
                />
                {messageError && (
                  <p
                    id="suggestion-message-error"
                    role="alert"
                    className="flex items-center gap-1.5 text-[0.8125rem] text-[var(--status-danger)]"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{messageError}</span>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="suggestion-contact"
                  className="block text-[0.8125rem] font-medium text-[var(--text-secondary)]"
                >
                  Prénom ou contact{" "}
                  <span className="font-normal text-[var(--text-tertiary)]">
                    (optionnel)
                  </span>
                </label>
                <input
                  id="suggestion-contact"
                  type="text"
                  maxLength={100}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  disabled={isSending}
                  placeholder="Laisse vide pour rester anonyme"
                  className="min-h-[40px] w-full rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[0.875rem] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none sm:bg-[var(--bg-elevated)]"
                />
              </div>

              <button
                type="submit"
                disabled={isSending}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#E70021] px-4 text-[0.875rem] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] disabled:opacity-60 cursor-pointer"
              >
                {isSending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Envoi en cours…</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Envoyer</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
    </ModalDialog>
  );
}
