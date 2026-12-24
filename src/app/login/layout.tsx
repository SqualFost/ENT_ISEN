import type { Metadata } from "next";
import React from "react";
import { buildPublicMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPublicMetadata({
  title: "Connexion WebAurion",
  absoluteTitle: "ENT ISEN Méditerranée — Connexion WebAurion & Mode Démo",
  description:
    "Connecte-toi à l’ENT ISEN Méditerranée (campus de Toulon) avec WebAurion : emploi du temps, relevé de notes, simulateur ECTS, annales, absences et mode démo.",
  path: "/login",
  keywords: [
    "ENT ISEN Méditerranée",
    "connexion ENT ISEN",
    "WebAurion ISEN",
    "ISEN Toulon",
    "emploi du temps ISEN",
    "simulateur ECTS ISEN",
    "annales ISEN",
    "mode démo ENT ISEN",
  ],
});

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <link
        rel="preload"
        as="image"
        href="/images/campus-toulon-mobile.webp"
        media="(max-width: 1023px)"
        fetchPriority="high"
      />
      <link
        rel="preload"
        as="image"
        href="/images/campus-toulon-desktop.webp"
        media="(min-width: 1024px)"
        fetchPriority="high"
      />
      {children}
    </>
  );
}
