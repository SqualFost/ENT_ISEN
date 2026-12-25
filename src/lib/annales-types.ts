export type AnnaleDocType = "sujet" | "corrige" | "sujet_corrige" | "fiche";

export type AnnaleStatus = "pending" | "approved" | "rejected";

export interface AnnaleItem {
  id: string;
  title: string;
  year: string;
  major: string;
  semester: string;
  subject: string;
  academic_year: string;
  doc_type: AnnaleDocType;
  file_name: string;
  file_mime: string;
  file_size: number;
  author_display: string;
  created_at: string;
  download_url?: string;
}

export interface AnnaleDbRow extends AnnaleItem {
  file_path: string;
  submitted_by: string;
  status: AnnaleStatus;
  rejection_reason: string | null;
  discord_message_id?: string | null;
  reviewed_at: string | null;
}

export const MAX_ANNALE_FILE_BYTES = 10 * 1024 * 1024; // 10 Mo

export const ALLOWED_ANNALE_MIMES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const DOC_TYPE_META: Record<
  AnnaleDocType,
  { label: string; shortLabel: string; pillClass: string }
> = {
  sujet: {
    label: "Sujet",
    shortLabel: "Sujet",
    pillClass: "bg-[#E9E8FA] text-[#3A38A8] dark:bg-[#24234A] dark:text-[#CBCAFF]",
  },
  corrige: {
    label: "Corrigé",
    shortLabel: "Corrigé",
    pillClass: "bg-[#E2F5E7] text-[#1C6B32] dark:bg-[#11331B] dark:text-[#9DE5B0]",
  },
  sujet_corrige: {
    label: "Sujet + Corrigé",
    shortLabel: "Sujet + Corrigé",
    pillClass: "bg-[#E1EFF7] text-[#1B5E85] dark:bg-[#122D3D] dark:text-[#A9D8F2]",
  },
  fiche: {
    label: "Fiche de révision",
    shortLabel: "Fiche",
    pillClass: "bg-[#FFF0DB] text-[#8A5000] dark:bg-[#3A2808] dark:text-[#FFD08A]",
  },
};

export const ACADEMIC_YEAR_OPTIONS = [
  "2026-2027",
  "2025-2026",
  "2024-2025",
  "2023-2024",
  "2022-2023",
  "2021-2022",
  "Antérieur",
];

/**
 * Extracts numeric academic year rank (1..5) from ISEN year labels
 * such as "N1", "N2", "N3", "ISEN4", "ISENA4", "ISEN5".
 */
export function getYearRank(year: string | null | undefined): number {
  if (!year) return 5;
  const match = year.match(/(\d)/);
  if (!match) return 5;
  const n = Number(match[1]);
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : 5;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 Ko";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

export function getFileFormatLabel(mime: string): string {
  if (mime === "application/pdf") return "PDF";
  if (mime === "image/jpeg") return "JPG";
  if (mime === "image/png") return "PNG";
  if (mime === "image/webp") return "WebP";
  return "Fichier";
}

export const DEMO_ANNALES: AnnaleItem[] = [
  {
    id: "demo-annale-1",
    title: "Partiel Architecture Logicielle — Patterns & Clean Archi",
    year: "ISEN4",
    major: "DEV_LOGICIEL",
    semester: "S7",
    subject: "Architecture Logicielle",
    academic_year: "2024-2025",
    doc_type: "sujet_corrige",
    file_name: "partiel-archi-logicielle-2024.pdf",
    file_mime: "application/pdf",
    file_size: 1_450_000,
    author_display: "Lucas M.",
    created_at: "2025-11-18T14:20:00Z",
  },
  {
    id: "demo-annale-2",
    title: "DS Intelligence Artificielle — Recherche heuristique & A*",
    year: "ISEN4",
    major: "DEV_LOGICIEL",
    semester: "S7",
    subject: "Intelligence Artificielle",
    academic_year: "2024-2025",
    doc_type: "sujet",
    file_name: "ds-ia-heuristiques-2024.pdf",
    file_mime: "application/pdf",
    file_size: 620_000,
    author_display: "Anonyme",
    created_at: "2025-11-12T09:10:00Z",
  },
  {
    id: "demo-annale-3",
    title: "Fiche récap Linux Shell, processus & pipes",
    year: "ISEN4",
    major: "DEV_LOGICIEL",
    semester: "S7",
    subject: "Linux Shell",
    academic_year: "2025-2026",
    doc_type: "fiche",
    file_name: "fiche-linux-shell.pdf",
    file_mime: "application/pdf",
    file_size: 380_000,
    author_display: "Camille R.",
    created_at: "2025-11-25T17:45:00Z",
  },
  {
    id: "demo-annale-4",
    title: "Corrigé Partiel Systèmes d'Exploitation — Threads & Mutex",
    year: "N3",
    major: "CIN/UI",
    semester: "S5",
    subject: "Systèmes d'Exploitation",
    academic_year: "2023-2024",
    doc_type: "corrige",
    file_name: "corrige-os-s5-2023.pdf",
    file_mime: "application/pdf",
    file_size: 890_000,
    author_display: "Théo B.",
    created_at: "2025-10-04T11:30:00Z",
  },
];
