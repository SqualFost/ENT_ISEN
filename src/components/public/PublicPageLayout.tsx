import React from "react";
import Link from "next/link";
import { ChevronRight, ExternalLink } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { PublicThemeToggle } from "@/components/public/PublicThemeToggle";
import {
  GITHUB_API_URL,
  GITHUB_ENT_URL,
  PUBLIC_SEO_PATHS,
  SITE_NAME,
  buildBreadcrumbJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

const SPECULATION_RULES_JSON = serializeJsonLd({
  prerender: [
    {
      source: "list",
      urls: [...PUBLIC_SEO_PATHS],
      eagerness: "moderate",
    },
  ],
});

export type PublicPagePath = "/fonctionnalites" | "/faq" | "/a-propos";

export interface PublicPageLayoutProps {
  currentPath: PublicPagePath;
  breadcrumbLabel: string;
  children: React.ReactNode;
}

const NAV_LINKS: ReadonlyArray<{ href: PublicPagePath; label: string }> = [
  { href: "/fonctionnalites", label: "Fonctionnalités" },
  { href: "/faq", label: "FAQ" },
  { href: "/a-propos", label: "À propos" },
];

export function PublicPageLayout({
  currentPath,
  breadcrumbLabel,
  children,
}: PublicPageLayoutProps) {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Accueil", path: "/login" },
    { name: breadcrumbLabel, path: currentPath },
  ]);

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-clip bg-[var(--bg-page)] text-[var(--text-primary)] md:bg-[var(--bg-desktop)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(breadcrumbJsonLd),
        }}
      />
      <script
        type="speculationrules"
        dangerouslySetInnerHTML={{
          __html: SPECULATION_RULES_JSON,
        }}
      />

      <a
        href="#main-content"
        className="visually-hidden fixed left-4 top-4 z-[60] rounded-[8px] bg-[var(--tint)] px-4 py-2.5 text-sm font-semibold text-white shadow-lg"
      >
        Aller au contenu principal
      </a>

      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-desktop)] bg-[var(--bg-nav-bar)] backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[920px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 sm:flex-nowrap sm:px-6 sm:py-3">
          <Link
            href="/login"
            aria-label={`${SITE_NAME} — Accueil et connexion`}
            className="order-1 inline-flex shrink-0 items-center rounded-[8px] py-0.5"
          >
            <BrandLogo size="sm" />
          </Link>

          <div className="order-2 flex shrink-0 items-center gap-2 sm:order-3">
            <PublicThemeToggle />
            <Link
              href="/login"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] bg-[#E70021] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--tint-hover)] sm:min-h-9 sm:rounded-[8px] sm:px-3.5 sm:py-1.5"
            >
              Connexion
            </Link>
          </div>

          <nav
            aria-label="Navigation principale"
            className="order-3 w-full border-t border-[var(--border-row)] pt-2 sm:order-2 sm:w-auto sm:border-t-0 sm:pt-0"
          >
            <ul className="flex items-center gap-1 sm:gap-1.5">
              {NAV_LINKS.map((item) => {
                const isActive = item.href === currentPath;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={`inline-flex min-h-[40px] items-center rounded-[8px] px-3 text-sm whitespace-nowrap transition-colors sm:min-h-[36px] ${
                        isActive
                          ? "bg-[var(--bg-nav-active)] font-semibold text-[var(--text-primary)]"
                          : "font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[920px] flex-1 px-4 pt-6 pb-14 sm:px-6 sm:pt-8 sm:pb-20"
      >
        {/* Semantic Breadcrumbs */}
        <nav aria-label="Fil d'Ariane" className="mb-6">
          <ol className="flex flex-wrap items-center gap-1.5 text-[0.8125rem] text-[var(--text-secondary)]">
            <li>
              <Link
                href="/login"
                className="transition-colors hover:text-[var(--text-primary)] hover:underline"
              >
                Accueil
              </Link>
            </li>
            <li aria-hidden="true" className="text-[var(--text-tertiary)]">
              <ChevronRight className="h-3.5 w-3.5" />
            </li>
            <li
              aria-current="page"
              className="font-medium text-[var(--text-primary)]"
            >
              {breadcrumbLabel}
            </li>
          </ol>
        </nav>

        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border-desktop)] bg-[var(--bg-surface)] md:bg-[var(--bg-elevated)]">
        <div className="mx-auto w-full max-w-[920px] px-4 py-8 sm:px-6 sm:py-10">
          <div className="grid gap-8 sm:grid-cols-[1.45fr_1fr_1fr]">
            <div className="flex flex-col gap-3">
              <Link
                href="/login"
                aria-label={`${SITE_NAME} — Connexion`}
                className="inline-flex w-fit items-center rounded-[8px]"
              >
                <BrandLogo size="sm" />
              </Link>
              <p className="max-w-[320px] text-[0.8125rem] leading-[1.55] text-[var(--text-secondary)]">
                Interface étudiante open source et installable (PWA) pour
                consulter WebAurion plus rapidement, sur mobile comme sur
                ordinateur.
              </p>
              <p className="text-[0.8125rem] font-medium text-[var(--text-secondary)]">
                Campus de Toulon
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold tracking-[0.04em] text-[var(--text-secondary)] uppercase">
                Navigation
              </p>
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                <li>
                  <Link
                    href="/login"
                    className="text-[var(--text-primary)] transition-colors hover:text-[var(--tint-text)]"
                  >
                    Connexion &amp; Mode Démo
                  </Link>
                </li>
                <li>
                  <Link
                    href="/fonctionnalites"
                    className="text-[var(--text-primary)] transition-colors hover:text-[var(--tint-text)]"
                  >
                    Fonctionnalités
                  </Link>
                </li>
                <li>
                  <Link
                    href="/faq"
                    className="text-[var(--text-primary)] transition-colors hover:text-[var(--tint-text)]"
                  >
                    Questions fréquentes (FAQ)
                  </Link>
                </li>
                <li>
                  <Link
                    href="/a-propos"
                    className="text-[var(--text-primary)] transition-colors hover:text-[var(--tint-text)]"
                  >
                    À propos du projet
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold tracking-[0.04em] text-[var(--text-secondary)] uppercase">
                Code source
              </p>
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                <li>
                  <a
                    href={GITHUB_ENT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[var(--text-primary)] transition-colors hover:text-[var(--tint-text)]"
                  >
                    <span>ENT_ISEN (Next.js)</span>
                    <ExternalLink
                      className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]"
                      aria-hidden="true"
                    />
                  </a>
                </li>
                <li>
                  <a
                    href={GITHUB_API_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[var(--text-primary)] transition-colors hover:text-[var(--tint-text)]"
                  >
                    <span>API_ISEN (Rust / Axum)</span>
                    <ExternalLink
                      className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]"
                      aria-hidden="true"
                    />
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-1 border-t border-[var(--border-row)] pt-5 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between">
            <p>{SITE_NAME} · Campus de Toulon</p>
            <p>Projet étudiant indépendant maintenu par SqualFost et Nitrozer</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
