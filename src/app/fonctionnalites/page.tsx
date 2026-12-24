import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookMarked,
  Calculator,
  Calendar,
  Clock,
  Download,
  GraduationCap,
  Moon,
  Search,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { PublicPageLayout } from "@/components/public/PublicPageLayout";
import { buildPublicMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPublicMetadata({
  title: "Fonctionnalités",
  absoluteTitle: "Fonctionnalités — ENT ISEN Méditerranée (Agenda & Notes)",
  description:
    "Emploi du temps WebAurion avec export ICS, relevé de notes, simulateur de moyenne ECTS, annales de partiels et absences pour l’ISEN Méditerranée à Toulon.",
  path: "/fonctionnalites",
  keywords: [
    "ENT ISEN Méditerranée",
    "emploi du temps WebAurion",
    "export ICS ISEN",
    "simulateur moyenne ECTS ISEN",
    "annales partiels ISEN",
    "suivi absences ISEN",
  ],
});

const SECTION_ANCHORS = [
  { href: "#agenda", label: "Agenda & .ics" },
  { href: "#notes", label: "Notes & ECTS" },
  { href: "#annales", label: "Annales" },
  { href: "#quotidien", label: "Absences, ⌘K & PWA" },
] as const;

const COURSE_TYPE_BADGES = [
  {
    code: "CM",
    classes:
      "bg-[#E9E8FA] text-[#3A38A8] dark:bg-[#24234A] dark:text-[#CBCAFF]",
  },
  {
    code: "TD",
    classes:
      "bg-[#E1EFF7] text-[#1B5E85] dark:bg-[#122D3D] dark:text-[#A9D8F2]",
  },
  {
    code: "TP",
    classes:
      "bg-[#E2F5E7] text-[#1C6B32] dark:bg-[#11331B] dark:text-[#9DE5B0]",
  },
  {
    code: "EXAM",
    classes:
      "bg-[#FCE4E7] text-[#A3001A] dark:bg-[#3D0F16] dark:text-[#FFB3BC]",
  },
  {
    code: "PROJET",
    classes:
      "bg-[#FFF0DB] text-[#8A5000] dark:bg-[#3A2808] dark:text-[#FFD08A]",
  },
] as const;

export default function FonctionnalitesPage() {
  return (
    <PublicPageLayout
      currentPath="/fonctionnalites"
      breadcrumbLabel="Fonctionnalités"
    >
      {/* Hero */}
      <header className="border-b border-[var(--border-desktop)] pb-8">
        <p className="inline-flex items-center rounded-full bg-[var(--tint-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--tint-text)]">
          Campus de Toulon
        </p>
        <h1 className="mt-3 text-[28px] leading-[1.15] font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[36px]">
          Toutes les fonctionnalités de l’ENT ISEN Méditerranée
        </h1>
        <p className="mt-3 max-w-[700px] text-[16px] leading-[1.6] text-[var(--text-secondary)]">
          Conçu comme une alternative rapide et installable à WebAurion, l’ENT
          réunit ton emploi du temps, ton relevé de notes avec calcul ECTS, tes
          annales de partiels et ton suivi d’absences dans une interface fluide
          sur mobile comme sur ordinateur.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/login"
            className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#E70021] px-4 text-[15px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)]"
          >
            <span>Se connecter ou tester la démo</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/faq"
            className="inline-flex h-[44px] items-center justify-center rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-4 text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
          >
            Consulter la FAQ
          </Link>
        </div>

        <nav
          aria-label="Accès rapide aux sections"
          className="mt-6 flex flex-wrap gap-2"
        >
          {SECTION_ANCHORS.map((anchor) => (
            <a
              key={anchor.href}
              href={anchor.href}
              className="inline-flex min-h-[36px] items-center rounded-full border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              {anchor.label}
            </a>
          ))}
        </nav>
      </header>

      <div className="mt-10 flex flex-col gap-12">
        {/* Section 1: Emploi du temps & Export .ics */}
        <section id="agenda" aria-labelledby="heading-agenda" className="scroll-mt-24">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--tint-soft)] text-[var(--tint-text)]">
              <Calendar className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <h2
              id="heading-agenda"
              className="text-[22px] font-bold tracking-[-0.015em] text-[var(--text-primary)] sm:text-[25px]"
            >
              Emploi du temps WebAurion &amp; synchronisation .ics
            </h2>
          </div>
          <p className="mt-2.5 max-w-[720px] text-[15px] leading-[1.6] text-[var(--text-secondary)]">
            Dès l’accueil, une carte dédiée affiche ton cours en cours ou ton
            prochain cours avec la salle mise en avant et la progression horaire.
            L’onglet Agenda adapte ensuite l’affichage à ton écran.
          </p>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Navigation tactile et clavier
              </h3>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Sur mobile, un carrousel 3 panneaux suit ton doigt en temps réel
                (<span className="tabular-nums">J-1 / Jour / J+1</span>) avec
                préchargement silencieux des jours et semaines adjacentes. Sur
                ordinateur, profite du mini-calendrier mensuel, de la bascule
                Jour / Semaine et des flèches{" "}
                <kbd className="rounded bg-[var(--bg-fill)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-primary)]">
                  ←
                </kbd>{" "}
                <kbd className="rounded bg-[var(--bg-fill)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-primary)]">
                  →
                </kbd>
                .
              </p>
            </article>

            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Filtres et détails de chaque créneau
              </h3>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Chaque cours est identifié par un code couleur filtrable et
                s’ouvre en un clic pour consulter la salle, l’enseignant, les
                groupes concernés et le module WebAurion associé.
              </p>
              <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                {COURSE_TYPE_BADGES.map((badge) => (
                  <span
                    key={badge.code}
                    className={`rounded-[6px] px-2 py-0.5 text-[11px] font-semibold tracking-[0.02em] ${badge.classes}`}
                  >
                    {badge.code}
                  </span>
                ))}
              </div>
            </article>

            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center gap-2">
                <Download
                  className="h-4 w-4 shrink-0 text-[var(--tint-text)]"
                  aria-hidden="true"
                />
                <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                  Export calendrier .ics
                </h3>
              </div>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Exporte ton emploi du temps au format iCalendar standard (
                <code className="font-mono text-[13px] text-[var(--text-primary)]">
                  .ics
                </code>
                ) depuis l’Agenda ou ton Profil pour l’importer directement dans
                Apple Calendar, Google Calendar ou Microsoft Outlook.
              </p>
            </article>
          </div>
        </section>

        {/* Section 2: Notes, Maquettes ECTS & Simulateur */}
        <section id="notes" aria-labelledby="heading-notes" className="scroll-mt-24">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--tint-soft)] text-[var(--tint-text)]">
              <GraduationCap className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <h2
              id="heading-notes"
              className="text-[22px] font-bold tracking-[-0.015em] text-[var(--text-primary)] sm:text-[25px]"
            >
              Relevé de notes, maquettes ECTS &amp; simulateur de moyenne
            </h2>
          </div>
          <p className="mt-2.5 max-w-[720px] text-[15px] leading-[1.6] text-[var(--text-secondary)]">
            Plus besoin de reconstruire un tableur à chaque semestre : l’ENT
            applique automatiquement la maquette pédagogique de ton cursus pour
            suivre tes Unités d’Enseignement, tes crédits ECTS et tes objectifs.
          </p>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Calcul pondéré par UE, ECTS et rattrapages
              </h3>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Regroupement automatique des notes par UE selon la maquette de
                ta filière, calcul pondéré de la moyenne générale et décompte
                des crédits ECTS validés. Bascule en un geste le mode{" "}
                <strong className="font-semibold text-[var(--text-primary)]">
                  Rattrapages
                </strong>
                , consulte l’onglet <em>Toutes les notes</em> ou repère les{" "}
                <em>Notes hors maquette</em>.
              </p>
            </article>

            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center gap-2">
                <Calculator
                  className="h-4 w-4 shrink-0 text-[var(--tint-text)]"
                  aria-hidden="true"
                />
                <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                  « Il te faut combien ? » et mode Simulation
                </h3>
              </div>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Calcule la note minimale requise pour valider une UE ou atteindre
                une moyenne cible. Active le{" "}
                <strong className="font-semibold text-[var(--text-primary)]">
                  mode Simulation
                </strong>{" "}
                pour modifier des notes existantes, ajouter des évaluations
                fictives et observer instantanément le delta de moyenne via le
                panneau <em>« Ce qui change »</em>.
              </p>
            </article>

            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5 md:col-span-2">
              <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Positionnement min / moyenne / max dans la promotion
              </h3>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Lorsque les statistiques de classe sont publiées sur WebAurion,
                chaque matière affiche une barre de positionnement situant ta
                note par rapport au minimum, à la moyenne et au maximum de la
                promotion, avec alignement typographique{" "}
                <span className="tabular-nums">tabular-nums</span> pour une
                lecture immédiate.
              </p>
            </article>
          </div>
        </section>

        {/* Section 3: Annales */}
        <section id="annales" aria-labelledby="heading-annales" className="scroll-mt-24">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--tint-soft)] text-[var(--tint-text)]">
              <BookMarked className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <h2
              id="heading-annales"
              className="text-[22px] font-bold tracking-[-0.015em] text-[var(--text-primary)] sm:text-[25px]"
            >
              Annales de partiels filtrées par cursus
            </h2>
          </div>
          <p className="mt-2.5 max-w-[720px] text-[15px] leading-[1.6] text-[var(--text-secondary)]">
            Révise avec les sujets, corrigés et fiches partagés par les
            étudiants de l’ISEN Méditerranée, dans un espace réservé aux comptes
            WebAurion vérifiés (avec un aperçu fictif accessible en Mode Démo).
          </p>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Filtrage intelligent sur ton cursus
              </h3>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Les documents sont filtrés automatiquement selon ton année, ton
                semestre, ta majeure et le tronc commun, avec téléchargement
                direct sécurisé par session WebAurion.
              </p>
            </article>

            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                Dépôt PDF ou fusion multi-photos et modération
              </h3>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Partage un sujet en déposant directement un fichier PDF ou
                jusqu’à <span className="tabular-nums font-medium text-[var(--text-primary)]">15</span>{" "}
                photos fusionnées automatiquement en un seul PDF dans ton
                navigateur. Chaque contribution passe par une modération rapide
                avant publication.
              </p>
            </article>
          </div>
        </section>

        {/* Section 4: Absences, Recherche, OLED, SWR & Mode Démo */}
        <section
          id="quotidien"
          aria-labelledby="heading-quotidien"
          className="scroll-mt-24"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--tint-soft)] text-[var(--tint-text)]">
              <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <h2
              id="heading-quotidien"
              className="text-[22px] font-bold tracking-[-0.015em] text-[var(--text-primary)] sm:text-[25px]"
            >
              Absences, recherche ⌘K, mode sombre OLED &amp; hors-ligne
            </h2>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center gap-2">
                <Clock
                  className="h-4 w-4 shrink-0 text-[var(--tint-text)]"
                  aria-hidden="true"
                />
                <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                  Suivi clair des absences
                </h3>
              </div>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Synthèse visuelle avec barre proportionnelle entre absences
                justifiées et injustifiées, filtres segmentés (<em>Toutes</em>,{" "}
                <em>Injustifiées</em>, <em>Justifiées</em>), recherche par
                matière et historique classé chronologiquement.
              </p>
            </article>

            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center gap-2">
                <Search
                  className="h-4 w-4 shrink-0 text-[var(--tint-text)]"
                  aria-hidden="true"
                />
                <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                  Recherche globale ⌘K
                </h3>
              </div>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Appuie sur{" "}
                <kbd className="rounded bg-[var(--bg-fill)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-primary)]">
                  ⌘K
                </kbd>{" "}
                (ou{" "}
                <kbd className="rounded bg-[var(--bg-fill)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-primary)]">
                  Ctrl+K
                </kbd>
                ) pour retrouver instantanément un cours, une salle, un
                enseignant, une note ou une absence parmi tes données en cache.
              </p>
            </article>

            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center gap-2">
                <Moon
                  className="h-4 w-4 shrink-0 text-[var(--tint-text)]"
                  aria-hidden="true"
                />
                <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                  Mode sombre OLED &amp; profil complet
                </h3>
              </div>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Choisis entre les thèmes Clair, Sombre OLED (noir pur{" "}
                <code className="font-mono text-[12px] text-[var(--text-primary)]">
                  #000000
                </code>
                ) ou Système sans flash lumineux au chargement. Retrouve aussi
                ta photo étudiante, ton dossier administratif WebAurion et un
                formulaire <em>Suggestions &amp; Bugs</em> intégré.
              </p>
            </article>

            <article className="flex flex-col gap-2 rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center gap-2">
                <WifiOff
                  className="h-4 w-4 shrink-0 text-[var(--tint-text)]"
                  aria-hidden="true"
                />
                <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
                  Cache hors-ligne SWR &amp; Mode Démo
                </h3>
              </div>
              <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                Le cache <strong>Stale-While-Revalidate</strong> local affiche
                instantanément tes dernières données même sans réseau en amphi,
                puis les actualise en arrière-plan. Besoin d’essayer sans compte
                ? Le <strong>Mode Démo</strong> ouvre toute l’application en 1
                clic.
              </p>
            </article>
          </div>
        </section>

        {/* Bottom CTA & Contextual Internal Links */}
        <section
          aria-labelledby="heading-cta"
          className="rounded-[18px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-6 sm:p-7"
        >
          <h2
            id="heading-cta"
            className="text-[20px] font-bold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            Prêt à essayer l’ENT ISEN ?
          </h2>
          <p className="mt-2 max-w-[640px] text-[14px] leading-[1.6] text-[var(--text-secondary)]">
            Connecte-toi avec tes identifiants WebAurion habituels ou explore
            toutes les vues immédiatement grâce au Mode Démo. Des questions sur
            la confidentialité ou l’installation en PWA ? Consulte notre{" "}
            <Link
              href="/faq"
              className="font-medium text-[var(--tint-text)] hover:underline"
            >
              FAQ dédiée
            </Link>{" "}
            ou découvre{" "}
            <Link
              href="/a-propos"
              className="font-medium text-[var(--tint-text)] hover:underline"
            >
              l’architecture open source du projet
            </Link>
            .
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#E70021] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)]"
            >
              <span>Accéder à la connexion</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/a-propos"
              className="inline-flex h-[44px] items-center justify-center rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-4 text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-fill)]"
            >
              Sécurité &amp; open source
            </Link>
          </div>
        </section>
      </div>
    </PublicPageLayout>
  );
}
