"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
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
import { useMediaQuery } from "@/lib/use-media-query";

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, login, loginDemo } = useAuth();
  const { toggleTheme } = useTheme();
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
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

  useEffect(() => {
    if (!helpOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHelpOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [helpOpen]);

  if (isLoading || isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-page)] md:bg-[var(--bg-desktop)]">
        <Loader2 className="h-6 w-6 animate-spin text-[#E70021]" />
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

  const handleDemo = () => {
    loginDemo();
    router.replace("/");
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg-page)] text-[var(--text-primary)] lg:grid lg:grid-cols-2 lg:bg-[var(--bg-desktop)]">
      {!isDesktop ? (
        /* ==================== MOBILE LAYOUT (< lg) ==================== */
        <div className="flex min-h-screen flex-col">
        {/* Top Campus Photo with Fade Gradient */}
        <div className="relative h-[240px] w-full shrink-0 overflow-hidden bg-[#2A2B30]">
          <Image
            src="/images/campus-toulon-mobile.webp"
            alt="Le campus ISEN de Toulon, place Georges-Pompidou"
            fill
            priority
            fetchPriority="high"
            loading="eager"
            className="object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-b from-transparent to-[#F2F2F7] dark:to-[#000000]"
          />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Basculer le thème clair ou sombre"
            className="absolute top-3 right-4 flex h-[44px] w-[44px] items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors hover:bg-black/50 cursor-pointer"
          >
            <Sun className="hidden h-5 w-5 dark:inline" />
            <Moon className="inline h-5 w-5 dark:hidden" />
          </button>
        </div>

        {/* Overlapping Content Column */}
        <main className="relative -mt-9 flex flex-1 flex-col px-4 pb-6">
          <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col">
            <div className="px-1">
              <BrandLogo size="lg" />
            </div>

            <h1 className="mt-4 px-1 text-[28px] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
              Connexion
            </h1>
            <p className="mt-1 px-1 text-[17px] leading-[1.35] text-[var(--text-secondary)]">
              Avec tes identifiants WebAurion.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-[12px] bg-[var(--status-danger-soft)] px-3.5 py-3 text-[14px] leading-snug text-[var(--status-danger)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              aria-label="Connexion WebAurion"
              noValidate
              className="mt-5"
            >
              {/* iOS Grouped Card Inputs */}
              <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)]">
                <div className="flex items-center px-4">
                  <label
                    htmlFor="username-mobile"
                    className="w-[116px] shrink-0 text-[16px] text-[var(--text-primary)]"
                  >
                    Identifiant
                  </label>
                  <input
                    id="username-mobile"
                    name="username"
                    type="text"
                    autoComplete="username"
                    placeholder="prenom.nom"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={isSubmitting}
                    className="h-[46px] min-w-0 flex-1 border-0 bg-transparent text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
                  />
                </div>
                <div
                  aria-hidden="true"
                  className="ml-4 h-px bg-[var(--border-subtle)]"
                />
                <div className="flex items-center pr-1 pl-4">
                  <label
                    htmlFor="password-mobile"
                    className="w-[116px] shrink-0 text-[16px] text-[var(--text-primary)]"
                  >
                    Mot de passe
                  </label>
                  <input
                    id="password-mobile"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Requis"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isSubmitting}
                    aria-invalid={Boolean(error)}
                    className="h-[46px] min-w-0 flex-1 border-0 bg-transparent text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword
                        ? "Masquer le mot de passe"
                        : "Afficher le mot de passe"
                    }
                    className="flex h-[44px] w-[44px] shrink-0 items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-5 w-5" />
                    ) : (
                      <Eye className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>

              <p className="mt-2 px-4 text-[13px] leading-[1.4] text-[var(--text-secondary)]">
                Ton mot de passe part directement à WebAurion. L&apos;ENT ne le
                garde jamais : tes données restent stockées localement dans ton
                navigateur.
              </p>

              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="mt-1 ml-1 inline-flex h-[44px] items-center px-3 text-[15px] text-[var(--tint-text)] cursor-pointer"
              >
                Mot de passe oublié ?
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-3 flex h-[50px] w-full items-center justify-center gap-2 rounded-[12px] bg-[#E70021] text-[17px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Connexion…</span>
                  </>
                ) : (
                  <span>{error ? "Réessayer" : "Se connecter"}</span>
                )}
              </button>

              <button
                type="button"
                onClick={handleDemo}
                className="mt-1 flex h-[44px] w-full items-center justify-center text-[17px] text-[var(--tint-text)] cursor-pointer"
              >
                Explorer en mode démo
              </button>
            </form>

            <p className="mt-auto pt-6 text-center text-[13px] text-[var(--text-secondary)]">
              ISEN Méditerranée, campus de Toulon
            </p>
          </div>
        </main>
        </div>
      ) : (
        /* ==================== DESKTOP LAYOUT (>= lg) ==================== */
        <>
        <div className="flex min-h-screen flex-col justify-between px-12 py-8">
        <div className="flex items-center justify-between">
          <BrandLogo size="md" />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Basculer le thème clair ou sombre"
            title="Changer de thème"
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Sun className="hidden h-4 w-4 dark:inline" />
            <Moon className="inline h-4 w-4 dark:hidden" />
          </button>
        </div>

        <main className="flex flex-1 items-center justify-center py-12">
          <form
            onSubmit={handleSubmit}
            aria-label="Connexion WebAurion"
            noValidate
            className="flex w-full max-w-[360px] flex-col gap-4"
          >
            <div>
              <h1 className="text-[28px] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
                Connexion
              </h1>
              <p className="mt-1.5 text-[14px] text-[var(--text-secondary)]">
                Utilise tes identifiants WebAurion habituels.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[10px] bg-[var(--status-danger-soft)] px-3.5 py-3 text-[13px] leading-relaxed text-[var(--status-danger)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="username-desktop"
                className="text-[14px] font-medium text-[var(--text-primary)]"
              >
                Identifiant
              </label>
              <input
                id="username-desktop"
                name="username"
                type="text"
                autoComplete="username"
                placeholder="prenom.nom"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isSubmitting}
                className="h-[40px] w-full rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between">
                <label
                  htmlFor="password-desktop"
                  className="text-[14px] font-medium text-[var(--text-primary)]"
                >
                  Mot de passe
                </label>
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  className="text-[13px] text-[var(--tint-text)] hover:underline cursor-pointer"
                >
                  Mot de passe oublié ?
                </button>
              </div>
              <div className="relative">
                <input
                  id="password-desktop"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Requis"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                  aria-invalid={Boolean(error)}
                  className="h-[40px] w-full rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] pr-10 pl-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[#E70021] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? "Masquer le mot de passe"
                      : "Afficher le mot de passe"
                  }
                  className="absolute top-0 right-0 flex h-[40px] w-[40px] items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex h-[40px] w-full items-center justify-center gap-2 rounded-[8px] bg-[#E70021] text-[14px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Connexion…</span>
                </>
              ) : (
                <span>Se connecter</span>
              )}
            </button>

            <div className="flex items-center gap-3 text-[13px] text-[var(--text-secondary)]">
              <span className="h-px flex-1 bg-[var(--border-desktop)]" />
              <span>ou</span>
              <span className="h-px flex-1 bg-[var(--border-desktop)]" />
            </div>

            <button
              type="button"
              onClick={handleDemo}
              className="flex h-[40px] w-full items-center justify-center rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              Explorer en mode démo
            </button>

            <p className="mt-1 flex items-start gap-2 text-[13px] leading-relaxed text-[var(--text-secondary)]">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Ton mot de passe part directement à WebAurion. L&apos;ENT ne le
                garde jamais : stockage uniquement local dans ton navigateur.
              </span>
            </p>
          </form>
        </main>

        <footer className="text-[13px] text-[var(--text-secondary)]">
          Toulon, Marseille, Nîmes
        </footer>
      </div>

        {/* Desktop Right Campus Photo */}
        <section
          aria-label="Campus ISEN Méditerranée Toulon"
          className="relative min-h-screen overflow-hidden bg-[#15161A]"
        >
        <Image
          src="/images/campus-toulon-desktop.webp"
          alt="Le campus ISEN de Toulon, place Georges-Pompidou : la Maison du Numérique et de l'Innovation"
          fill
          priority
          fetchPriority="high"
          loading="eager"
          className="object-cover object-[68%_50%]"
        />
        <span className="absolute bottom-6 left-6 rounded-full bg-black/55 px-3 py-1.5 text-[13px] font-medium text-white backdrop-blur-sm">
          Campus de Toulon
        </span>
      </section>
      </>
      )}

      {/* Forgot Password Sheet / Modal */}
      {helpOpen && (
        <div
          className="animate-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/35 sm:items-center sm:p-4 dark:bg-black/60"
          onClick={() => setHelpOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mot de passe oublié"
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet flex w-full flex-col gap-3 rounded-t-[14px] bg-[var(--bg-surface)] px-5 pt-5 pb-8 sm:max-w-[400px] sm:rounded-[14px] sm:border sm:border-[var(--border-desktop)] sm:pb-5"
          >
            <h2 className="text-[20px] font-bold text-[var(--text-primary)]">
              Mot de passe oublié
            </h2>
            <p className="text-[15px] leading-[1.45] text-[var(--text-secondary)]">
              L&apos;ENT utilise ton compte WebAurion : il n&apos;a pas de mot
              de passe à lui. Réinitialise-le sur WebAurion, ou contacte le
              support informatique du campus.
            </p>
            <a
              href="https://web.isen-mediterranee.fr"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 flex h-[46px] items-center justify-center rounded-[12px] bg-[var(--bg-fill)] text-[15px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-fill-strong)]"
            >
              Ouvrir WebAurion
            </a>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="h-[44px] text-[15px] font-medium text-[var(--tint-text)] cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
