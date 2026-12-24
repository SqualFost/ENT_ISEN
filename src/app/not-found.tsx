import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, HelpCircle, Info, LogIn } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { buildPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPrivateMetadata(
  "Page introuvable",
  "La page demandée sur l'ENT ISEN Méditerranée est introuvable ou a été déplacée."
);

const QUICK_LINKS = [
  {
    href: "/fonctionnalites",
    title: "Fonctionnalités",
    description:
      "Agenda WebAurion, export .ics, simulateur de moyenne ECTS et annales.",
    icon: BookOpen,
  },
  {
    href: "/faq",
    title: "Questions fréquentes",
    description:
      "Connexion WebAurion, sécurité, installation PWA et mode démo.",
    icon: HelpCircle,
  },
  {
    href: "/a-propos",
    title: "À propos",
    description:
      "Projet étudiant open-source pour le campus de Toulon.",
    icon: Info,
  },
] as const;

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] md:bg-[var(--bg-desktop)] flex flex-col">
      <header className="w-full border-b border-[var(--border-desktop)] bg-[var(--bg-surface)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-[920px] items-center justify-between px-4 py-3.5 sm:px-6">
          <Link
            href="/login"
            aria-label="ENT ISEN Méditerranée — Connexion"
            className="inline-flex min-h-[44px] items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tint)]"
          >
            <BrandLogo size="sm" />
          </Link>

          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--tint)] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)]"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Connexion</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[680px] flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-16">
        <section className="rounded-3xl border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-6 shadow-xs sm:p-10">
          <p className="inline-flex items-center rounded-full bg-[var(--tint-soft)] px-3 py-1 text-[13px] font-semibold tracking-tight text-[var(--tint-text)] tabular-nums">
            Erreur 404
          </p>

          <h1 className="mt-4 text-[28px] font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-[34px]">
            Page introuvable
          </h1>

          <p className="mt-3 text-[15px] leading-relaxed text-[var(--text-secondary)]">
            L’adresse que vous recherchez n’existe pas ou a été déplacée.
            Revenez à l’écran de connexion WebAurion ou explorez les pages
            publiques de l’ENT ISEN Méditerranée.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--tint)] px-5 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)]"
            >
              <span>Retour à la connexion</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <nav aria-label="Liens utiles" className="mt-8 border-t border-[var(--border-subtle)] pt-6">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Accès rapides
            </h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-3">
              {QUICK_LINKS.map(({ href, title, description, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="group flex h-full min-h-[44px] flex-col rounded-2xl border border-[var(--border-desktop)] bg-[var(--bg-elevated)] p-4 transition-colors hover:border-[var(--border-strong)]"
                  >
                    <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-[var(--text-primary)] group-hover:text-[var(--tint-text)]">
                      <Icon className="h-4 w-4 shrink-0 text-[var(--tint-text)]" aria-hidden="true" />
                      <span>{title}</span>
                    </span>
                    <span className="mt-1.5 text-[13px] leading-snug text-[var(--text-secondary)]">
                      {description}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </section>
      </main>
    </div>
  );
}
