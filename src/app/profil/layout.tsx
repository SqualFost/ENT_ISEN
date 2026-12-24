import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPrivateMetadata(
  "Profil",
  "Informations étudiantes WebAurion, choix du cursus, préférences d'affichage et gestion du cache local."
);

export default function ProfilLayout({ children }: { children: ReactNode }) {
  return children;
}
