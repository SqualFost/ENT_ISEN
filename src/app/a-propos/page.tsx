import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Code2,
  ExternalLink,
  Info,
  Lock,
  Server,
  ShieldCheck,
} from "lucide-react";
import { PublicPageLayout } from "@/components/public/PublicPageLayout";
import {
  GITHUB_API_URL,
  GITHUB_ENT_URL,
  GITHUB_NITROZER_URL,
  GITHUB_SQUALFOST_URL,
  buildAboutPageJsonLd,
  buildPublicMetadata,
  serializeJsonLd,
} from "@/lib/seo";

export const metadata: Metadata = buildPublicMetadata({
  title: "À propos",
  absoluteTitle: "À propos — ENT ISEN Méditerranée, Projet Open Source",
  description:
    "Découvrez le projet étudiant open source ENT ISEN Méditerranée (campus de Toulon) maintenu par SqualFost et Nitrozer : Next.js, API Rust et vie privée.",
  path: "/a-propos",
  keywords: [
    "ENT ISEN Méditerranée open source",
    "SqualFost",
    "Nitrozer",
    "ENT_ISEN Next.js",
    "API_ISEN Rust",
    "confidentialité WebAurion",
    "ISEN Toulon",
  ],
});

export default function AProposPage() {
  const aboutJsonLd = buildAboutPageJsonLd();

  return (
    <PublicPageLayout currentPath="/a-propos" breadcrumbLabel="À propos">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(aboutJsonLd),
        }}
      />
      {/* Hero */}
      <header className="border-b border-[var(--border-desktop)] pb-8">
        <p className="inline-flex items-center rounded-full bg-[var(--tint-soft)] px-3 py-1 text-xs font-semibold text-[var(--tint-text)]">
          Projet étudiant open source
        </p>
        <h1 className="mt-3 text-[1.75rem] leading-[1.15] font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-4xl">
          À propos de l’ENT ISEN Méditerranée
        </h1>
        <p className="mt-3 max-w-[700px] text-base leading-[1.6] text-[var(--text-secondary)]">
          Une interface web moderne, rapide et transparente développée pour les
          étudiants de l’ISEN Méditerranée sur le campus de{" "}
          <strong className="font-semibold text-[var(--text-primary)]">
            Toulon
          </strong>
          .
        </p>
      </header>

      <div className="mt-10 flex flex-col gap-11">
        {/* Author & Mission (E-E-A-T) */}
        <section aria-labelledby="heading-auteur">
          <h2
            id="heading-auteur"
            className="text-[1.375rem] font-bold tracking-[-0.015em] text-[var(--text-primary)] sm:text-2xl"
          >
            Un projet étudiant maintenu par SqualFost et Nitrozer
          </h2>

          <div className="mt-4 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="max-w-[620px] space-y-3 text-[0.9375rem] leading-[1.65] text-[var(--text-secondary)]">
                <p>
                  L’ENT ISEN Méditerranée est développé et maintenu de manière
                  indépendante par{" "}
                  <a
                    href={GITHUB_SQUALFOST_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-2 transition-colors hover:text-[var(--tint-text)]"
                  >
                    SqualFost
                  </a>{" "}
                  et{" "}
                  <a
                    href={GITHUB_NITROZER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-2 transition-colors hover:text-[var(--tint-text)]"
                  >
                    Nitrozer
                  </a>{" "}
                  (conception et développement du frontend du site). Le projet
                  est né d’un besoin concret sur le campus : consulter son
                  emploi du temps, ses notes, ses crédits ECTS et ses absences
                  WebAurion en quelques millisecondes depuis son téléphone ou son
                  ordinateur, sans lenteur ni rechargements répétitifs.
                </p>
                <p>
                  L’ensemble du code source est public afin que chaque étudiant
                  puisse vérifier exactement comment ses requêtes WebAurion sont
                  traitées, proposer des améliorations ou signaler un problème
                  via GitHub ou le formulaire <em>Suggestions &amp; Bugs</em>{" "}
                  intégré à l’application.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-end">
                <span className="rounded-full bg-[var(--bg-fill)] px-3 py-1 text-xs font-medium text-[var(--text-primary)]">
                  Campus de Toulon
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Open-Source Repositories */}
        <section aria-labelledby="heading-architecture">
          <h2
            id="heading-architecture"
            className="text-[1.375rem] font-bold tracking-[-0.015em] text-[var(--text-primary)] sm:text-2xl"
          >
            Architecture technique &amp; dépôts open source
          </h2>
          <p className="mt-2.5 max-w-[720px] text-[0.9375rem] leading-[1.6] text-[var(--text-secondary)]">
            Le projet repose sur deux dépôts GitHub complémentaires, conçus pour
            être auditables, rapides et légers.
          </p>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <article className="flex flex-col justify-between gap-4 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <div>
                <div className="flex items-center gap-2">
                  <Code2
                    className="h-[18px] w-[18px] shrink-0 text-[var(--tint-text)]"
                    aria-hidden="true"
                  />
                  <h3 className="text-[1.0625rem] font-semibold text-[var(--text-primary)]">
                    ENT_ISEN — Application Web &amp; PWA
                  </h3>
                </div>
                <p className="mt-2 text-sm leading-[1.6] text-[var(--text-secondary)]">
                  Frontend propulsé par <strong>Next.js 16</strong> (App
                  Router), <strong>React 19</strong>, TypeScript strict et
                  Tailwind CSS v4. Gère le cache local SWR, le moteur pur de
                  calcul UE/ECTS et de simulation, l’export calendrier{" "}
                  <code className="font-mono text-[0.8125rem] text-[var(--text-primary)]">
                    .ics
                  </code>{" "}
                  et les routes serveur minimales (annales et suggestions).
                </p>
              </div>
              <a
                href={GITHUB_ENT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] w-fit items-center gap-2 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-fill)]"
              >
                <span>Voir ENT_ISEN sur GitHub</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </article>

            <article className="flex flex-col justify-between gap-4 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <div>
                <div className="flex items-center gap-2">
                  <Server
                    className="h-[18px] w-[18px] shrink-0 text-[var(--tint-text)]"
                    aria-hidden="true"
                  />
                  <h3 className="text-[1.0625rem] font-semibold text-[var(--text-primary)]">
                    API_ISEN — Proxy Rust / Axum
                  </h3>
                </div>
                <p className="mt-2 text-sm leading-[1.6] text-[var(--text-secondary)]">
                  API REST écrite en <strong>Rust</strong> avec{" "}
                  <strong>Axum</strong> qui interroge WebAurion à la demande
                  pour l’emploi du temps, les notes, les absences et le profil.
                  Fonctionne uniquement en mémoire, sans base de données ni
                  stockage disque persistant.
                </p>
              </div>
              <a
                href={GITHUB_API_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] w-fit items-center gap-2 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-3.5 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-fill)]"
              >
                <span>Voir API_ISEN sur GitHub</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </article>
          </div>
        </section>

        {/* Privacy & Security */}
        <section aria-labelledby="heading-securite">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--status-success-soft)] text-[var(--status-success)]">
              <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <h2
              id="heading-securite"
              className="text-[1.375rem] font-bold tracking-[-0.015em] text-[var(--text-primary)] sm:text-2xl"
            >
              Confidentialité &amp; sécurité
            </h2>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center gap-2">
                <Lock
                  className="h-4 w-4 shrink-0 text-[var(--status-success)]"
                  aria-hidden="true"
                />
                <h3 className="text-[0.9375rem] font-semibold text-[var(--text-primary)]">
                  Aucun mot de passe stocké
                </h3>
              </div>
              <p className="text-sm leading-[1.6] text-[var(--text-secondary)]">
                Ton mot de passe est transmis uniquement au moment de la
                connexion vers WebAurion pour récupérer un jeton de session{" "}
                <code className="font-mono text-xs text-[var(--text-primary)]">
                  JSESSIONID
                </code>
                . Il n’est jamais journalisé, mis en cache ni conservé.
              </p>
            </article>

            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <h3 className="text-[0.9375rem] font-semibold text-[var(--text-primary)]">
                Cache local au navigateur
              </h3>
              <p className="text-sm leading-[1.6] text-[var(--text-secondary)]">
                Ton jeton de session et le cache Stale-While-Revalidate restent
                stockés localement dans ton navigateur (
                <code className="font-mono text-xs text-[var(--text-primary)]">
                  localStorage
                </code>
                ) et peuvent être effacés en un clic depuis la page Profil ou à
                la déconnexion.
              </p>
            </article>

            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <h3 className="text-[0.9375rem] font-semibold text-[var(--text-primary)]">
                Sans base de données de comptes
              </h3>
              <p className="text-sm leading-[1.6] text-[var(--text-secondary)]">
                Le proxy{" "}
                <code className="font-mono text-xs text-[var(--text-primary)]">
                  API_ISEN
                </code>{" "}
                ne stocke aucun compte étudiant. Seules les annales déposées
                volontairement sont hébergées sur Supabase et accessibles
                uniquement après vérification d’une session WebAurion active.
              </p>
            </article>
          </div>

          {/* Non-affiliation notice */}
          <aside
            aria-label="Mention d'indépendance"
            className="mt-5 flex items-start gap-3 rounded-[14px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] p-4 sm:p-5"
          >
            <Info
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--text-secondary)]"
              aria-hidden="true"
            />
            <div className="text-sm leading-[1.6] text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">
                Application étudiante indépendante et non officielle
              </p>
              <p className="mt-1">
                L’ENT ISEN Méditerranée est un projet étudiant open source
                indépendant : il n’est ni édité, ni affilié officiellement à
                l’administration de l’ISEN Méditerranée, ni à l’éditeur de
                WebAurion. En cas de doute sur un examen ou un relevé officiel,
                WebAurion fait toujours foi.
              </p>
            </div>
          </aside>
        </section>

        {/* Bottom CTA & Internal Links */}
        <section
          aria-labelledby="heading-apropos-cta"
          className="rounded-[18px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-6 sm:p-7"
        >
          <h2
            id="heading-apropos-cta"
            className="text-xl font-bold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            Découvrir l’ENT en pratique
          </h2>
          <p className="mt-2 max-w-[640px] text-sm leading-[1.6] text-[var(--text-secondary)]">
            Consulte le détail des outils sur la page{" "}
            <Link
              href="/fonctionnalites"
              className="font-medium text-[var(--tint-text)] hover:underline"
            >
              Fonctionnalités
            </Link>{" "}
            ou parcours la{" "}
            <Link
              href="/faq"
              className="font-medium text-[var(--tint-text)] hover:underline"
            >
              FAQ
            </Link>{" "}
            pour connaître les étapes d’installation PWA et d’export calendrier.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#E70021] px-5 py-2 text-[0.9375rem] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)]"
            >
              <span>Se connecter ou tester la démo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/faq"
              className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-fill)]"
            >
              Lire la FAQ
            </Link>
          </div>
        </section>
      </div>
    </PublicPageLayout>
  );
}
