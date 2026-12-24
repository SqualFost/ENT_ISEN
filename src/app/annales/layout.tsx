import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPrivateMetadata(
  "Annales",
  "Annales de partiels, sujets, corrigés et fiches de révision par cursus pour les étudiants de l'ISEN Méditerranée."
);

export default function AnnalesLayout({ children }: { children: ReactNode }) {
  return children;
}
