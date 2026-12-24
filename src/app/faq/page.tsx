import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { PublicPageLayout } from "@/components/public/PublicPageLayout";
import {
  buildFaqJsonLd,
  buildPublicMetadata,
  serializeJsonLd,
} from "@/lib/seo";

export const metadata: Metadata = buildPublicMetadata({
  title: "FAQ",
  absoluteTitle: "FAQ ENT ISEN Méditerranée — Connexion, Notes, Agenda & PWA",
  description:
    "Toutes les réponses sur l’ENT ISEN Méditerranée : connexion WebAurion, sécurité du mot de passe, simulateur ECTS, export ICS, annales, hors-ligne et PWA.",
  path: "/faq",
  keywords: [
    "FAQ ENT ISEN",
    "connexion WebAurion ISEN",
    "sécurité mot de passe ENT ISEN",
    "installer PWA ENT ISEN",
    "export ICS WebAurion",
    "simulateur moyenne ECTS ISEN",
  ],
});

interface FaqItem {
  question: string;
  answer: string;
}

interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "acces-securite",
    title: "Connexion, sécurité et différence avec WebAurion",
    items: [
      {
        question: "Comment se connecter à l’ENT ISEN Méditerranée ?",
        answer:
          "Utilise tes identifiants WebAurion habituels (généralement au format prenom.nom et ton mot de passe ISEN) sur la page de connexion. L’application n’a pas de compte séparé : en cas de mot de passe oublié, réinitialise-le directement sur web.isen-mediterranee.fr ou contacte le support informatique de ton campus.",
      },
      {
        question: "Mon mot de passe WebAurion est-il stocké ou enregistré ?",
        answer:
          "Non, jamais. Lors de la connexion, ton mot de passe transite uniquement vers WebAurion via le proxy open source API_ISEN pour obtenir un jeton de session temporaire (JSESSIONID). Aucun mot de passe n’est loggé ni sauvegardé, et l’API ne dispose d’aucune base de données de comptes : seuls le jeton de session et le cache SWR restent enregistrés localement dans ton navigateur.",
      },
      {
        question:
          "Quelle est la différence entre cet ENT et WebAurion officiel ?",
        answer:
          "WebAurion reste la plateforme officielle de l’administration de l’ISEN Méditerranée. Cet ENT est une initiative étudiante indépendante et open source qui lit tes données WebAurion en temps réel pour proposer une interface beaucoup plus rapide sur mobile et ordinateur, un cache hors-ligne, l’export calendrier .ics, le calculateur/simulateur de moyenne ECTS et un espace d’annales.",
      },
    ],
  },
  {
    id: "outils-application",
    title: "Notes, emploi du temps, annales, PWA et hors-ligne",
    items: [
      {
        question:
          "Comment fonctionne le simulateur de moyenne et le calcul des crédits ECTS ?",
        answer:
          "La page Notes associe tes résultats WebAurion aux maquettes académiques de ton cursus (année, semestre et filière) pour calculer automatiquement les moyennes pondérées par UE, la moyenne générale et les crédits ECTS validés. L’outil « Il te faut combien ? » calcule la note minimale nécessaire pour valider une UE ou atteindre un objectif, tandis que le mode Simulation permet d’éditer ou d’ajouter des notes fictives avec prise en compte des rattrapages et affichage du delta en temps réel.",
      },
      {
        question:
          "Comment synchroniser mon emploi du temps avec Apple Calendar, Google Calendar ou Outlook (.ics) ?",
        answer:
          "Depuis la page Agenda ou les réglages de ton Profil, lance l’export calendrier .ics. L’application génère un fichier iCalendar standard (RFC 5545) contenant tes créneaux, horaires, salles et enseignants, que tu peux importer directement dans Apple Calendar, Google Calendar ou Microsoft Outlook.",
      },
      {
        question:
          "Comment installer l’ENT ISEN comme application (PWA) sur iPhone (iOS) et Android ?",
        answer:
          "L’ENT ISEN est une Progressive Web App installable sans passer par l’App Store ni le Play Store. Sur iPhone ou iPad avec Safari, ouvre l’ENT, touche le bouton Partager puis sélectionne « Sur l’écran d’accueil ». Sur Android avec Chrome, ouvre le menu du navigateur puis touche « Installer l’application » ou « Ajouter à l’écran d’accueil ».",
      },
      {
        question:
          "Comment fonctionnent les annales de partiels et comment en partager ?",
        answer:
          "L’espace Annales est réservé aux étudiants disposant d’une session WebAurion valide et filtre automatiquement les sujets, corrigés et fiches selon ton cursus et le tronc commun. Pour contribuer, tu peux déposer un fichier PDF ou jusqu’à 15 photos qui sont fusionnées automatiquement en un seul PDF directement dans ton navigateur ; chaque dépôt est vérifié par modération avant d’être visible par la promo.",
      },
      {
        question:
          "Puis-je tester l’ENT sans identifiants ISEN grâce au Mode Démo ?",
        answer:
          "Oui. Sur la page de connexion, clique sur « Explorer en mode démo » pour accéder immédiatement en 1 clic à l’ensemble des pages — accueil, agenda, relevé de notes, simulateur ECTS, annales et absences — avec un jeu de données fictif complet, sans aucun compte requis.",
      },
      {
        question:
          "L’application fonctionne-t-elle hors-ligne et comment effacer mes données locales ?",
        answer:
          "Oui, grâce au cache Stale-While-Revalidate (SWR) stocké localement dans ton navigateur : ton dernier emploi du temps, tes notes et tes absences restent consultables même sans réseau en amphi, puis se synchronisent dès que la connexion revient. Tu peux vider ce cache local à tout moment depuis la page Profil ou effacer ta session en cliquant sur « Se déconnecter ».",
      },
    ],
  },
];

const ALL_FAQ_ITEMS: FaqItem[] = FAQ_GROUPS.flatMap((group) => group.items);

export default function FaqPage() {
  const faqJsonLd = buildFaqJsonLd(ALL_FAQ_ITEMS);

  return (
    <PublicPageLayout currentPath="/faq" breadcrumbLabel="FAQ">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(faqJsonLd),
        }}
      />

      {/* Hero */}
      <header className="border-b border-[var(--border-desktop)] pb-8">
        <p className="inline-flex items-center rounded-full bg-[var(--tint-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--tint-text)]">
          Aide &amp; questions fréquentes
        </p>
        <h1 className="mt-3 text-[28px] leading-[1.15] font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[36px]">
          Questions fréquentes sur l’ENT ISEN Méditerranée
        </h1>
        <p className="mt-3 max-w-[700px] text-[16px] leading-[1.6] text-[var(--text-secondary)]">
          Tout ce qu’il faut savoir sur la connexion WebAurion, la sécurité de
          tes identifiants, le simulateur de moyenne ECTS, l’export calendrier
          .ics, les annales et l’installation en application PWA.
        </p>
      </header>

      {/* FAQ Groups */}
      <div className="mt-9 flex flex-col gap-10">
        {FAQ_GROUPS.map((group, groupIndex) => (
          <section
            key={group.id}
            id={group.id}
            aria-labelledby={`heading-${group.id}`}
          >
            <h2
              id={`heading-${group.id}`}
              className="text-[20px] font-bold tracking-[-0.015em] text-[var(--text-primary)] sm:text-[22px]"
            >
              {group.title}
            </h2>

            <div className="mt-4 divide-y divide-[var(--border-row)] overflow-hidden rounded-[16px] border border-[var(--border-desktop)] bg-[var(--bg-surface)]">
              {group.items.map((item, itemIndex) => (
                <details
                  key={item.question}
                  open={groupIndex === 0 && itemIndex === 0}
                  className="group faq-item"
                >
                  <summary className="flex min-h-[54px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-[15px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] [&::-webkit-details-marker]:hidden">
                    <span>{item.question}</span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="px-5 pb-5 text-[14px] leading-[1.65] text-[var(--text-secondary)]">
                    <p>{item.answer}</p>
                  </div>
                </details>
              ))}
            </div>
          </section>
        ))}

        {/* Contextual Navigation Card */}
        <section
          aria-labelledby="heading-faq-next"
          className="rounded-[18px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] p-6 sm:p-7"
        >
          <h2
            id="heading-faq-next"
            className="text-[20px] font-bold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            Aller plus loin
          </h2>
          <p className="mt-2 max-w-[640px] text-[14px] leading-[1.6] text-[var(--text-secondary)]">
            Découvre le détail de chaque module sur la page{" "}
            <Link
              href="/fonctionnalites"
              className="font-medium text-[var(--tint-text)] hover:underline"
            >
              Fonctionnalités
            </Link>{" "}
            ou consulte l’architecture technique et les engagements de vie
            privée sur la page{" "}
            <Link
              href="/a-propos"
              className="font-medium text-[var(--tint-text)] hover:underline"
            >
              À propos
            </Link>
            . Une idée ou un bug à signaler ? Un module{" "}
            <em>Suggestions &amp; Bugs</em> est accessible directement une fois
            connecté.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[10px] bg-[#E70021] px-5 text-[15px] font-semibold text-white transition-colors hover:bg-[var(--tint-hover)]"
            >
              <span>Ouvrir l’ENT ou le Mode Démo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/fonctionnalites"
              className="inline-flex h-[44px] items-center justify-center rounded-[10px] border border-[var(--border-desktop)] bg-[var(--bg-elevated)] px-4 text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-fill)]"
            >
              Voir les fonctionnalités
            </Link>
          </div>
        </section>
      </div>
    </PublicPageLayout>
  );
}
