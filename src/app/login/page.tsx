"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Lock,
  User,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ArrowRight,
  Sun,
  Moon,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { IsenApiError } from "@/lib/isen-api";

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, login, loginDemo } = useAuth();
  const { toggleTheme } = useTheme();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("reason") === "expired") {
        return "Votre session WebAurion a expiré ou le serveur n'a pas répondu à temps. Veuillez vous reconnecter.";
      }
    }
    return null;
  });

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace("/");
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)]">
        <Loader2 className="h-6 w-6 animate-spin text-[#e70021]" />
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError("Veuillez saisir votre identifiant et votre mot de passe.");
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await login(trimmedUser, password);
      router.replace("/");
    } catch (err) {
      if (err instanceof IsenApiError) {
        setError(err.message);
      } else {
        setError("Une erreur inattendue est survenue lors de la connexion.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoLogin = () => {
    if (isSubmitting) return;
    setError(null);
    loginDemo();
    router.replace("/");
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#0b0e18] text-[var(--text-primary)] lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(440px,540px)]">
      {/* Mobile Full-Bleed Blurred Campus Backdrop (< lg) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden lg:hidden"
      >
        <Image
          src="/images/login-bg.jpg"
          alt=""
          fill
          priority
          className="scale-105 object-cover blur-[3px]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#1e2042]/60 via-[#1e2042]/75 to-[#0b0e18]/92 dark:from-[#0b0e18]/65 dark:via-[#0b0e18]/80 dark:to-[#0b0e18]/95" />
      </div>

      {/* Desktop Left Column: Architectural Campus Photo Showcase (>= lg) */}
      <section
        aria-label="Campus ISEN Méditerranée Toulon"
        className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-14"
      >
        <Image
          src="/images/login-bg.jpg"
          alt="Campus ISEN Méditerranée Toulon — Maison du Numérique et de l'Innovation"
          fill
          priority
          className="object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#131827]/75 via-[#131827]/18 to-[#0b0e18]/92"
        />

        {/* Top Lockup */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e70021] font-display text-sm font-extrabold tracking-tight text-white shadow-md">
              ISEN
            </div>
            <div>
              <p className="font-display text-base font-bold leading-tight text-white">
                ISEN Méditerranée
              </p>
              <p className="mono-num text-[11px] font-medium tracking-wider text-[#80b8d3]">
                MAISON DU NUMÉRIQUE · TOULON
              </p>
            </div>
          </div>

          <span className="mono-num rounded-lg border border-white/20 bg-[#0b0e18]/55 px-3 py-1.5 text-[11px] font-medium tracking-wide text-white/95 backdrop-blur-sm">
            ANNÉE 2025–2026
          </span>
        </div>

        {/* Bottom Editorial Statement */}
        <div className="relative z-10 max-w-xl space-y-5">
          <div className="h-1 w-11 rounded-full bg-[#e70021]" />
          <h2 className="font-display text-4xl font-extrabold leading-[1.12] tracking-tight text-white">
            L&apos;ENT pensé pour votre quotidien d&apos;ingénieur.
          </h2>
          <p className="text-sm leading-relaxed text-white/85">
            Agenda de la semaine, calcul officiel de moyenne sur les 4 années ISEN,
            suivi des absences et simulateur de notes — en accès direct sur votre
            navigateur.
          </p>

          <div className="grid grid-cols-3 gap-6 border-t border-white/20 pt-5">
            <div>
              <p className="mono-num text-xl font-bold text-[#80b8d3]">23</p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.07em] text-white/70">
                Maquettes semestres
              </p>
            </div>
            <div>
              <p className="mono-num text-xl font-bold text-[#80b8d3]">100%</p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.07em] text-white/70">
                Autonome · Zero DB
              </p>
            </div>
            <div>
              <p className="mono-num text-xl font-bold text-[#80b8d3]">PWA</p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.07em] text-white/70">
                Mobile &amp; Hors-ligne
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Auth Workspace (Mobile Overlay + Desktop Right Panel) */}
      <main className="relative z-10 flex min-h-screen flex-col justify-between px-4 py-6 sm:px-6 lg:bg-[var(--bg-surface)] lg:px-14 lg:py-10">
        {/* Top Bar */}
        <div className="mx-auto flex w-full max-w-md items-center justify-between gap-3 lg:max-w-none">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e70021] font-display text-xs font-extrabold tracking-tight text-white shadow-md">
              ISEN
            </div>
            <div>
              <p className="font-display text-base font-bold leading-tight text-white">
                ENT ISEN
              </p>
              <p className="mono-num text-[11px] font-medium tracking-wider text-[#80b8d3]">
                TOULON · MÉDITERRANÉE
              </p>
            </div>
          </div>

          <span className="hidden text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)] lg:inline">
            Portail WebAurion
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Basculer le thème"
            title="Changer de thème"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/15 px-3 text-xs font-medium text-white backdrop-blur-md transition-colors hover:bg-white/25 lg:border-[var(--border-subtle)] lg:bg-[var(--bg-elevated)] lg:text-[var(--text-secondary)] lg:hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Sun className="hidden h-4 w-4 dark:inline" />
            <Moon className="inline h-4 w-4 dark:hidden" />
            <span className="hidden lg:inline dark:lg:hidden">Sombre</span>
            <span className="hidden dark:lg:inline">Clair</span>
          </button>
        </div>

        {/* Mobile Hero Caption (< lg) */}
        <div className="mx-auto my-5 w-full max-w-md px-1 lg:hidden">
          <div className="mb-2 h-0.5 w-8 rounded-full bg-[#e70021]" />
          <h2 className="font-display text-2xl font-bold leading-tight tracking-tight text-white">
            Votre espace étudiant, clair et instantané.
          </h2>
          <p className="mt-1 text-xs text-white/80">
            Emploi du temps, notes, ECTS et simulateur WebAurion.
          </p>
        </div>

        {/* Auth Card (Glassmorphic Slate on Mobile, Flat Structured Panel on Desktop) */}
        <div className="mx-auto w-full max-w-md rounded-2xl border border-white/65 bg-white/95 p-5 shadow-2xl backdrop-blur-xl sm:p-6 dark:border-[#242d45] dark:bg-[#131827]/93 lg:my-auto lg:max-w-none lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none lg:backdrop-blur-none lg:dark:bg-transparent">
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)] lg:text-[28px] lg:leading-tight">
                Connexion à votre espace
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)] lg:text-sm">
                Saisissez votre identifiant étudiant ISEN (
                <span className="mono-num font-medium text-[var(--text-primary)]">
                  prenom.nom
                </span>
                ) et votre mot de passe WebAurion.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="username"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)] lg:text-sm"
                >
                  Identifiant WebAurion
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    placeholder="prenom.nom"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={isSubmitting}
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pr-4 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#3a8fb7] focus:outline-none focus:ring-2 focus:ring-[#80b8d3]/35 dark:focus:border-[#80b8d3]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)] lg:text-sm"
                >
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isSubmitting}
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pr-12 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#3a8fb7] focus:outline-none focus:ring-2 focus:ring-[#80b8d3]/35 dark:focus:border-[#80b8d3]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? "Masquer le mot de passe"
                        : "Afficher le mot de passe"
                    }
                    className="absolute right-1 top-1/2 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-[#e70021]/30 bg-[var(--status-danger-soft)] px-3.5 py-3 text-xs leading-relaxed text-[var(--status-danger)] sm:text-sm"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#e70021] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#b4001a] disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Connexion en cours...</span>
                  </>
                ) : (
                  <>
                    <span>Se connecter</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
              <span className="mx-3 shrink-0 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                ou accès découverte
              </span>
              <div className="flex-grow border-t border-[var(--border-subtle)]" />
            </div>

            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={isSubmitting}
              className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[#26264c] hover:bg-[var(--border-subtle)]/40 disabled:opacity-60 disabled:cursor-default dark:hover:border-[#80b8d3] cursor-pointer"
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full bg-[#3a8fb7] dark:bg-[#80b8d3]"
              />
              <span>Essayer en mode Démo (ISEN4)</span>
            </button>

            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-success)]" />
              <p>
                <strong className="font-semibold text-[var(--text-primary)]">
                  Confidentialité :
                </strong>{" "}
                Application 100 % autonome. Vos identifiants transitent
                directement vers l&apos;API officielle ISEN sans aucune base de
                données intermédiaire. Vos données sont uniquement stockées
                localement dans votre navigateur.
              </p>
            </div>
          </div>
        </div>

        {/* Desktop Footer */}
        <footer className="mt-6 hidden items-center justify-between text-xs text-[var(--text-muted)] lg:flex">
          <span>ISEN Méditerranée · Yncréa</span>
          <span className="mono-num text-[var(--isen-sky)]">
            educ.isen-mediterranee.fr
          </span>
        </footer>
      </main>
    </div>
  );
}
