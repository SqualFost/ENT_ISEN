"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Lock,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { IsenApiError } from "@/lib/isen-api";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { ModalDialog } from "@/components/ui/ModalDialog";

const emptySubscribe = () => () => {};

function isExpiredSessionQuery(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("reason") === "expired";
}

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, login, loginDemo } = useAuth();
  const { toggleTheme } = useTheme();

  const hasExpiredQuery = useSyncExternalStore(
    emptySubscribe,
    isExpiredSessionQuery,
    () => false
  );

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [dismissedExpiredError, setDismissedExpiredError] = useState(false);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const error =
    formError ??
    (hasExpiredQuery && !dismissedExpiredError
      ? "Votre session WebAurion a expiré ou le serveur n'a pas répondu à temps. Veuillez vous reconnecter."
      : null);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/");
    }
  }, [isLoading, isAuthenticated, router]);

  if (isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] md:bg-[var(--bg-desktop)]">
        <Loader2 className="h-6 w-6 animate-spin text-[#E70021]" />
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDismissedExpiredError(true);
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setFormError("Veuillez saisir votre identifiant et votre mot de passe.");
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      await login(trimmedUser, password);
      router.replace("/");
    } catch (err) {
      if (err instanceof IsenApiError) {
        setFormError(err.message);
      } else {
        setFormError("Une erreur inattendue est survenue lors de la connexion.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemo = () => {
    loginDemo();
    router.replace("/");
  };

  return (
    <div className="relative grid min-h-screen w-full grid-cols-1 grid-rows-[auto_1fr] bg-[var(--bg-page)] text-[var(--text-primary)] lg:grid-cols-2 lg:grid-rows-1 lg:bg-[var(--bg-desktop)]">
      {/* Single Responsive Campus Hero (top banner on mobile, right column on desktop) */}
      <section
        aria-label="Campus ISEN Méditerranée Toulon"
        className="relative h-[240px] w-full overflow-hidden bg-[#2A2B30] lg:col-start-2 lg:row-start-1 lg:h-auto lg:min-h-screen lg:bg-[#15161A]"
      >
        <picture className="absolute inset-0 block h-full w-full">
          <source
            media="(min-width: 1024px)"
            srcSet="/images/campus-toulon-desktop.avif"
            type="image/avif"
            width={1200}
            height={800}
          />
          <source
            media="(min-width: 1024px)"
            srcSet="/images/campus-toulon-desktop.webp"
            type="image/webp"
            width={1200}
            height={800}
          />
          <source
            srcSet="/images/campus-toulon-mobile.avif"
            type="image/avif"
            width={820}
            height={540}
          />
          <img
            src="/images/campus-toulon-mobile.webp"
            alt="Le campus ISEN de Toulon, place Georges-Pompidou : la Maison du Numérique et de l'Innovation"
            width={820}
            height={540}
            fetchPriority="high"
            loading="eager"
            decoding="async"
            className="h-full w-full object-cover object-center lg:object-[68%_50%]"
          />
        </picture>
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-b from-transparent to-[#F2F2F7] dark:to-[#000000] lg:hidden"
        />
        <span className="absolute bottom-6 left-6 hidden rounded-full bg-black/55 px-3 py-1.5 text-[0.8125rem] font-medium text-white backdrop-blur-sm lg:inline-block">
          Campus de Toulon
        </span>
      </section>

      {/* Left / Primary Column */}
      <div className="static flex min-w-0 flex-col lg:relative lg:col-start-1 lg:row-start-1 lg:min-h-screen lg:justify-between lg:px-12 lg:py-8">
        {/* Single Theme Toggle (over hero on mobile, top-right of left column on desktop) */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Basculer le thème clair ou sombre"
          title="Changer de thème"
          className="absolute top-3 right-4 z-20 flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors hover:bg-black/50 lg:top-8 lg:right-12 lg:h-9 lg:w-9 lg:rounded-[8px] lg:border lg:border-[var(--border-desktop)] lg:bg-[var(--bg-surface)] lg:text-[var(--text-secondary)] lg:backdrop-blur-none lg:hover:bg-[var(--bg-elevated)] lg:hover:text-[var(--text-primary)]"
        >
          <Sun className="hidden h-5 w-5 dark:inline lg:h-4 lg:w-4" />
          <Moon className="inline h-5 w-5 dark:hidden lg:h-4 lg:w-4" />
        </button>

        {/* Brand Header */}
        <header className="relative z-10 -mt-9 px-4 lg:mt-0 lg:px-0">
          <div className="mx-auto w-full max-w-[420px] px-1 lg:mx-0 lg:max-w-none lg:px-0">
            <BrandLogo size="md" />
          </div>
        </header>

        {/* Main Login Form */}
        <main className="flex flex-1 flex-col px-4 pt-4 pb-6 lg:items-center lg:justify-center lg:px-0 lg:py-8">
          <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col lg:max-w-[380px] lg:flex-initial">
            <div className="px-1 lg:px-0">
              <h1 className="text-[1.625rem] leading-[1.2] font-bold tracking-[-0.02em] text-[var(--text-primary)] lg:text-[1.75rem]">
                Connexion à l&apos;ENT ISEN
              </h1>
              <p className="mt-1.5 text-[0.9375rem] leading-[1.4] text-[var(--text-secondary)] lg:text-[0.875rem]">
                Avec tes identifiants WebAurion ISEN Méditerranée.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-[12px] bg-[var(--status-danger-soft)] px-3.5 py-3 text-[0.875rem] leading-snug text-[var(--status-danger)] lg:rounded-[10px] lg:text-[0.8125rem] lg:leading-relaxed"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              aria-label="Connexion WebAurion"
              noValidate
              className="mt-5 flex flex-col lg:gap-4"
            >
              {/* Unified Inputs: iOS grouped card on mobile, stacked fields on desktop */}
              <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] lg:flex lg:flex-col lg:gap-4 lg:overflow-visible lg:rounded-none lg:bg-transparent">
                <div className="flex items-center px-4 lg:flex-col lg:items-stretch lg:gap-1.5 lg:px-0">
                  <label
                    htmlFor="username"
                    className="w-[116px] shrink-0 text-[1rem] text-[var(--text-primary)] lg:w-auto lg:text-[0.875rem] lg:font-medium"
                  >
                    Identifiant
                  </label>
                  <input
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="none"
                    enterKeyHint="next"
                    required
                    placeholder="prenom.nom"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        passwordInputRef.current?.focus();
                      }
                    }}
                    disabled={isSubmitting}
                    className="min-h-[46px] min-w-0 flex-1 border-0 bg-transparent text-[1rem] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none lg:min-h-[40px] lg:w-full lg:flex-none lg:rounded-[8px] lg:border lg:border-[var(--border-desktop)] lg:bg-[var(--bg-surface)] lg:px-3 lg:text-[0.875rem] lg:focus:border-[#E70021]"
                  />
                </div>

                <div
                  aria-hidden="true"
                  className="ml-4 h-px bg-[var(--border-subtle)] lg:hidden"
                />

                <div className="flex items-center pr-1 pl-4 lg:flex-col lg:items-stretch lg:gap-1.5 lg:px-0">
                  <label
                    htmlFor="password"
                    className="w-[116px] shrink-0 text-[1rem] text-[var(--text-primary)] lg:w-auto lg:text-[0.875rem] lg:font-medium"
                  >
                    Mot de passe
                  </label>
                  <div className="relative flex min-w-0 flex-1 items-center lg:flex-none">
                    <input
                      ref={passwordInputRef}
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      enterKeyHint="done"
                      required
                      placeholder="Requis"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isSubmitting}
                      aria-invalid={Boolean(formError)}
                      className="min-h-[46px] min-w-0 flex-1 border-0 bg-transparent text-[1rem] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none lg:min-h-[40px] lg:w-full lg:rounded-[8px] lg:border lg:border-[var(--border-desktop)] lg:bg-[var(--bg-surface)] lg:pr-10 lg:pl-3 lg:text-[0.875rem] lg:focus:border-[#E70021]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-pressed={showPassword}
                      aria-label={
                        showPassword
                          ? "Masquer le mot de passe"
                          : "Afficher le mot de passe"
                      }
                      className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] lg:absolute lg:top-0 lg:right-0 lg:h-[40px] lg:w-[40px]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5 lg:h-4 lg:w-4" />
                      ) : (
                        <Eye className="h-5 w-5 lg:h-4 lg:w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-1 flex justify-start lg:-mt-2 lg:justify-end">
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center px-1 text-[0.9375rem] text-[var(--tint-text)] hover:underline lg:min-h-0 lg:px-0 lg:text-[0.8125rem]"
                >
                  Mot de passe oublié ?
                </button>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-2 flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-[#E70021] py-2 text-[1.0625rem] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] disabled:opacity-60 lg:mt-0 lg:min-h-[40px] lg:rounded-[8px] lg:py-1.5 lg:text-[0.875rem]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin lg:h-4 lg:w-4" />
                    <span>Connexion…</span>
                  </>
                ) : (
                  <span>Se connecter</span>
                )}
              </button>

              <div className="hidden items-center gap-3 text-[0.8125rem] text-[var(--text-secondary)] lg:flex">
                <span className="h-px flex-1 bg-[var(--border-desktop)]" />
                <span>ou</span>
                <span className="h-px flex-1 bg-[var(--border-desktop)]" />
              </div>

              <button
                type="button"
                onClick={handleDemo}
                className="mt-1 flex min-h-[44px] w-full cursor-pointer items-center justify-center py-2 text-[1.0625rem] font-medium text-[var(--tint-text)] transition-colors lg:mt-0 lg:min-h-[40px] lg:rounded-[8px] lg:border lg:border-[var(--border-desktop)] lg:bg-[var(--bg-surface)] lg:py-1.5 lg:text-[0.875rem] lg:text-[var(--text-primary)] lg:hover:bg-[var(--bg-elevated)]"
              >
                Explorer en mode démo
              </button>

              <p className="mt-3 flex items-start gap-2 px-1 text-[0.8125rem] leading-[1.45] text-[var(--text-secondary)] lg:mt-1 lg:px-0">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Ton mot de passe part directement à WebAurion. L&apos;ENT ne le
                  garde jamais : tes données restent stockées localement dans ton
                  navigateur.
                </span>
              </p>
            </form>
          </div>
        </main>

        {/* Understated Semantic Footer & Internal Links */}
        <footer className="mt-auto border-t border-[var(--border-subtle)] px-4 pt-5 pb-6 lg:mt-0 lg:border-[var(--border-desktop)] lg:px-0 lg:pt-4 lg:pb-0">
          <div className="mx-auto flex w-full max-w-[420px] flex-col gap-2.5 lg:mx-0 lg:max-w-none">
            <section aria-labelledby="login-overview-heading">
              <h2
                id="login-overview-heading"
                className="text-[0.8125rem] font-semibold text-[var(--text-primary)]"
              >
                Ton espace étudiant ISEN Méditerranée
              </h2>
              <p className="mt-1 text-[0.8125rem] leading-[1.45] text-[var(--text-secondary)]">
                Emploi du temps WebAurion synchronisable (.ics), relevé de notes
                avec simulateur ECTS, suivi des absences et annales de partiels.
              </p>
            </section>

            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <nav
                aria-label="Découvrir l'ENT ISEN"
                className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] font-medium"
              >
                <Link
                  href="/fonctionnalites"
                  className="inline-flex min-h-[44px] items-center text-[var(--tint-text)] hover:underline lg:min-h-0"
                >
                  Fonctionnalités
                </Link>
                <Link
                  href="/faq"
                  className="inline-flex min-h-[44px] items-center text-[var(--tint-text)] hover:underline lg:min-h-0"
                >
                  FAQ
                </Link>
                <Link
                  href="/a-propos"
                  className="inline-flex min-h-[44px] items-center text-[var(--tint-text)] hover:underline lg:min-h-0"
                >
                  À propos
                </Link>
              </nav>
            </div>
          </div>
        </footer>
      </div>

      {/* Forgot Password Sheet / Modal */}
      {helpOpen && (
        <ModalDialog
          onClose={() => setHelpOpen(false)}
          ariaLabel="Mot de passe oublié"
          backdropClassName="fixed inset-0 z-50 flex items-end justify-center bg-black/35 sm:items-center sm:p-4 dark:bg-black/60"
          panelClassName="flex w-full flex-col gap-3 rounded-t-[14px] bg-[var(--bg-surface)] px-5 pt-5 pb-8 sm:max-w-[400px] sm:rounded-[14px] sm:border sm:border-[var(--border-desktop)] sm:pb-5"
        >
          <h2 className="text-[1.25rem] font-bold text-[var(--text-primary)]">
            Mot de passe oublié
          </h2>
          <p className="text-[0.9375rem] leading-[1.45] text-[var(--text-secondary)]">
            L&apos;ENT utilise ton compte WebAurion : il n&apos;a pas de mot de
            passe à lui. Réinitialise-le sur WebAurion, ou contacte le support
            informatique du campus.
          </p>
          <a
            href="https://ent.isen-mediterranee.fr/faces/Login.xhtml"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 flex min-h-[46px] items-center justify-center rounded-[12px] bg-[var(--bg-fill)] py-2 text-[0.9375rem] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-fill-strong)]"
          >
            Ouvrir WebAurion
          </a>
          <button
            type="button"
            onClick={() => setHelpOpen(false)}
            className="min-h-[44px] cursor-pointer py-2 text-[0.9375rem] font-medium text-[var(--tint-text)]"
          >
            Fermer
          </button>
        </ModalDialog>
      )}
    </div>
  );
}
