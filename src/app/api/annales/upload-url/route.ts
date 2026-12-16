import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  ALLOWED_ANNALE_MIMES,
  MAX_ANNALE_FILE_BYTES,
} from "@/lib/annales-types";
import {
  createSignedUploadUrl,
  isSupabaseConfigured,
} from "@/lib/annales-server";

const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REQUESTS_PER_WINDOW = 10;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(ip) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS
  );
  if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    rateBuckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  return false;
}

function sanitizeFileName(raw: string): string {
  const normalized = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return (normalized || "annale").slice(0, 80);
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

  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || "unknown";
  if (isRateLimited(ip)) {
    return NextResponse.json(
      {
        error:
          "Trop de tentatives d'envoi. Réessaie dans quelques minutes.",
      },
      { status: 429 }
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
  const fileName = typeof data.fileName === "string" ? data.fileName.trim() : "";
  const fileMime = typeof data.fileMime === "string" ? data.fileMime.trim() : "";
  const fileSize = typeof data.fileSize === "number" ? data.fileSize : 0;

  if (!fileName) {
    return NextResponse.json(
      { error: "Nom de fichier manquant." },
      { status: 400 }
    );
  }

  if (
    !(ALLOWED_ANNALE_MIMES as readonly string[]).includes(fileMime)
  ) {
    return NextResponse.json(
      {
        error:
          "Format non pris en charge. Formats acceptés : PDF, JPG, PNG ou WebP.",
      },
      { status: 400 }
    );
  }

  if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_ANNALE_FILE_BYTES) {
    return NextResponse.json(
      {
        error: "Le fichier dépasse la taille maximale autorisée (10 Mo).",
      },
      { status: 400 }
    );
  }

  const safeName = sanitizeFileName(fileName);
  const rand = crypto.randomBytes(6).toString("hex");
  const filePath = `pending/${Date.now()}-${rand}-${safeName}`;

  try {
    const { signedUrl } = await createSignedUploadUrl(filePath);
    return NextResponse.json({ signedUrl, filePath });
  } catch (err) {
    console.error("[annales/upload-url]", err);
    return NextResponse.json(
      {
        error:
          "Impossible de préparer le téléversement du fichier. Réessaie dans un instant.",
      },
      { status: 502 }
    );
  }
}
