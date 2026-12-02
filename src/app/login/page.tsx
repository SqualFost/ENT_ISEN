"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Lock,
  User,
  Sparkles,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { IsenApiError } from "@/lib/isen-api";

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading, login, loginDemo } = useAuth();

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
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#1a1c38] px-4 py-8 text-[var(--text-primary)]">
      {/* Blurred ISEN Toulon campus background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-cover bg-center bg-no-repeat blur-[6px] scale-105 brightness-90"
        style={{ backgroundImage: "url('/images/login-bg.jpg')" }}
      />
      {/* Harmonized ISEN Navy gradient overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#26264c]/75 via-[#1e2040]/65 to-[#12142b]/85 dark:from-[#0f1120]/85 dark:via-[#16182e]/80 dark:to-[#0a0b16]/90"
      />

      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-white/40 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-[#181a2e]/92">
        {/* ISEN Navy Header */}
        <div className="bg-gradient-to-r from-[#26264c] to-[#1b1d3d] px-6 py-7 text-white dark:from-[#14162b] dark:to-[#1e2140]">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#e70021] font-display text-base font-bold tracking-tight text-white shadow-lg shadow-[#e70021]/30">
              ISEN
            </div>
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-white">
                ENT ISEN Méditerranée
              </h1>
              <p className="text-sm text-[#80b8d3]">
                Connexion WebAurion · Campus Toulon &amp; Marseille
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]"
              >
                Identifiant WebAurion
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  id="username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="prenom.nom"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isSubmitting}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2.5 pr-4 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:border-[#26264c] focus:outline-none focus:ring-2 focus:ring-[#80b8d3]/40 dark:focus:border-[#80b8d3]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]"
              >
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2.5 pr-12 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:border-[#26264c] focus:outline-none focus:ring-2 focus:ring-[#80b8d3]/40 dark:focus:border-[#80b8d3]"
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
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#e70021]" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#e70021] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#b4001a] disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Connexion en cours...</span>
                </>
              ) : (
                <span>Se connecter</span>
              )}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[var(--border-subtle)]" />
            <span className="mx-3 shrink-0 text-xs font-medium uppercase text-[var(--text-secondary)]">
              ou
            </span>
            <div className="flex-grow border-t border-[var(--border-subtle)]" />
          </div>

          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={isSubmitting}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#26264c]/25 bg-[#26264c]/6 px-4 py-2.5 text-sm font-semibold text-[#26264c] transition-colors hover:bg-[#26264c]/12 disabled:opacity-60 disabled:cursor-default dark:border-[#80b8d3]/30 dark:bg-[#80b8d3]/10 dark:text-[#80b8d3] dark:hover:bg-[#80b8d3]/20 cursor-pointer"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>Essayer en mode Démo</span>
          </button>

          <div className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-page)] p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1f8f4e] dark:text-[#34c774]" />
            <p>
              <strong>Confidentialité :</strong> Application 100 % autonome. Vos
              identifiants transitent directement vers l&apos;API officielle ISEN
              sans aucune base de données intermédiaire. Vos données sont
              uniquement mises en cache localement dans votre navigateur.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
