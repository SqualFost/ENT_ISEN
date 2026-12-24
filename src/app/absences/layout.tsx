import type { Metadata } from "next";
import type { ReactNode } from "react";
import { buildPrivateMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPrivateMetadata(
  "Absences",
  "Suivi des absences justifiées et injustifiées synchronisées depuis WebAurion ISEN Méditerranée."
);

export default function AbsencesLayout({ children }: { children: ReactNode }) {
  return children;
}
