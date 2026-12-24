import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPrivateMetadata(
  "Agenda",
  "Emploi du temps WebAurion ISEN Méditerranée, vue jour et semaine, détails de cours et export calendrier .ics."
);

export default function AgendaLayout({ children }: { children: ReactNode }) {
  return children;
}
