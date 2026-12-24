import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPrivateMetadata(
  "Notes & Simulateur ECTS",
  "Relevé de notes WebAurion, calcul pondéré des moyennes d'UE, crédits ECTS, rattrapages et simulateur de moyenne."
);

export default function NotesLayout({ children }: { children: ReactNode }) {
  return children;
}
