import { NextResponse } from "next/server";
import {
  ALLOWED_ANNALE_MIMES,
  DOC_TYPE_META,
  MAX_ANNALE_FILE_BYTES,
  getYearRank,
  type AnnaleDocType,
  type AnnaleItem,
} from "@/lib/annales-types";
import { createCursusSubjectMatcher } from "@/lib/annales-curriculum";
import {
  createSignedDownloadUrl,
  insertAnnale,
  isSupabaseConfigured,
  listApprovedAnnales,
  sendDiscordAnnaleModeration,
} from "@/lib/annales-server";

const SUBMIT_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_SUBMITS_PER_WINDOW = 8;
const submitBuckets = new Map<string, number[]>();

function isSubmitRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (submitBuckets.get(ip) ?? []).filter(
    (t) => now - t < SUBMIT_RATE_WINDOW_MS
  );
  if (timestamps.length >= MAX_SUBMITS_PER_WINDOW) {
    submitBuckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  submitBuckets.set(ip, timestamps);
  return false;
}

function getRequestOrigin(req: Request): string {
  const forwardedHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto =
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return new URL(req.url).origin;
}

export async function GET(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ items: [], configured: false });
  }

  const { searchParams } = new URL(req.url);
  const maxYear = searchParams.get("maxYear")?.trim() || "";
  const year = searchParams.get("year")?.trim() || "";
  const major = searchParams.get("major")?.trim() || "";
  const semester = searchParams.get("semester")?.trim() || "";
  const docType = searchParams.get("docType")?.trim() || "";
  const q = searchParams.get("q")?.trim().toLowerCase() || "";

  try {
    const rows = await listApprovedAnnales();
    const maxRank = maxYear ? getYearRank(maxYear) : 5;
    const cursusMatcher =
      year && major ? createCursusSubjectMatcher(year, major) : null;

    const filtered: AnnaleItem[] = rows
      .filter((row) => {
        if (cursusMatcher) {
          if (!cursusMatcher.matches(row)) return false;
        } else {
          if (getYearRank(row.year) > maxRank) return false;
          if (year && row.year !== year) return false;
          if (major && row.major !== major) return false;
        }
        if (semester && row.semester !== semester) return false;
        if (docType && row.doc_type !== docType) return false;
        if (q) {
          const hay =
            `${row.title} ${row.subject} ${row.major} ${row.academic_year} ${row.year} ${row.semester}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((row) => ({
        id: row.id,
        title: row.title,
        year: row.year,
        major: row.major,
        semester: row.semester,
        subject: row.subject,
        academic_year: row.academic_year,
        doc_type: row.doc_type,
        file_name: row.file_name,
        file_mime: row.file_mime,
        file_size: row.file_size,
        author_display: row.author_display,
        created_at: row.created_at,
      }));

    return NextResponse.json({ items: filtered, configured: true });
  } catch (err) {
    console.error("[annales GET]", err);
    return NextResponse.json(
      { error: "Impossible de charger les annales pour le moment." },
      { status: 502 }
    );
  }
}

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Le stockage des annales n'est pas encore configuré sur le serveur.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Requête JSON invalide." },
      { status: 400 }
    );
  }

  const data = body as Record<string, unknown>;

  // Honeypot anti-bot
  if (typeof data.website === "string" && data.website.trim().length > 0) {
    return NextResponse.json({ ok: true });
  }

  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || "unknown";
  if (isSubmitRateLimited(ip)) {
    return NextResponse.json(
      {
        error:
          "Tu as envoyé plusieurs annales récemment. Patiente quelques minutes avant d'en déposer une autre.",
      },
      { status: 429 }
    );
  }

  const str = (key: string, maxLen = 140): string =>
    typeof data[key] === "string" ? data[key].trim().slice(0, maxLen) : "";

  const title = str("title", 140);
  const year = str("year", 20);
  const major = str("major", 80);
  const semester = str("semester", 20);
  const subject = str("subject", 120);
  const academic_year = str("academic_year", 24);
  const doc_type = str("doc_type", 24) as AnnaleDocType;
  const file_path = str("file_path", 260);
  const file_name = str("file_name", 140);
  const file_mime = str("file_mime", 64);
  const file_size = typeof data.file_size === "number" ? data.file_size : 0;
  const author_display = str("author_display", 80) || "Anonyme";
  const submitted_by = str("submitted_by", 100) || "Étudiant ISEN";

  if (!title || title.length < 3) {
    return NextResponse.json(
      { error: "Ajoute un titre descriptif (au moins 3 caractères)." },
      { status: 400 }
    );
  }

  if (!year || !major || !semester || !subject || !academic_year) {
    return NextResponse.json(
      { error: "Merci de renseigner le cursus, la matière et l'année." },
      { status: 400 }
    );
  }

  if (!(doc_type in DOC_TYPE_META)) {
    return NextResponse.json(
      { error: "Type de document invalide." },
      { status: 400 }
    );
  }

  if (
    !file_path.startsWith("pending/") ||
    file_path.includes("..") ||
    !file_name
  ) {
    return NextResponse.json(
      { error: "Chemin de fichier invalide." },
      { status: 400 }
    );
  }

  if (!(ALLOWED_ANNALE_MIMES as readonly string[]).includes(file_mime)) {
    return NextResponse.json(
      { error: "Format de fichier non autorisé." },
      { status: 400 }
    );
  }

  if (
    !Number.isFinite(file_size) ||
    file_size <= 0 ||
    file_size > MAX_ANNALE_FILE_BYTES
  ) {
    return NextResponse.json(
      { error: "Taille de fichier invalide (max 10 Mo)." },
      { status: 400 }
    );
  }

  try {
    const row = await insertAnnale({
      title,
      year,
      major,
      semester,
      subject,
      academic_year,
      doc_type,
      file_path,
      file_name,
      file_mime,
      file_size,
      author_display,
      submitted_by,
    });

    const previewUrl = await createSignedDownloadUrl(
      row.file_path,
      7 * 24 * 3600
    );
    const origin = getRequestOrigin(req);

    try {
      await sendDiscordAnnaleModeration(row, origin, previewUrl);
    } catch (discordErr) {
      console.error("[annales POST] Discord notification failed:", discordErr);
    }

    return NextResponse.json({ ok: true, id: row.id }, { status: 201 });
  } catch (err) {
    console.error("[annales POST]", err);
    return NextResponse.json(
      {
        error:
          "Impossible d'enregistrer ton annale pour le moment. Réessaie dans un instant.",
      },
      { status: 502 }
    );
  }
}
