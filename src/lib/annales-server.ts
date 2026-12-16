import crypto from "crypto";
import {
  DOC_TYPE_META,
  formatFileSize,
  getFileFormatLabel,
  type AnnaleDbRow,
  type AnnaleDocType,
  type AnnaleStatus,
} from "./annales-types";

const BUCKET_NAME = "annales";

function getSupabaseConfig(): { url: string; serviceKey: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

function getModerationSecret(): string {
  return (
    process.env.ANNALES_MODERATION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    ""
  );
}

export function signModerationToken(
  id: string,
  action: "approve" | "reject"
): string {
  const secret = getModerationSecret();
  if (!secret) return "";
  return crypto
    .createHmac("sha256", secret)
    .update(`${id}:${action}`)
    .digest("hex");
}

export function verifyModerationToken(
  id: string,
  action: "approve" | "reject",
  sig: string
): boolean {
  const expected = signModerationToken(id, action);
  if (!expected || !sig || expected.length !== sig.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "utf8"),
      Buffer.from(sig, "utf8")
    );
  } catch {
    return false;
  }
}

function encodeStoragePath(filePath: string): string {
  return filePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/**
 * Generates a short-lived signed upload URL directly in Supabase Storage
 * so the browser can PUT files up to 10 Mo without hitting Vercel's 4.5 Mo body limit.
 */
export async function createSignedUploadUrl(filePath: string): Promise<{
  signedUrl: string;
  token: string;
}> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error("Supabase n'est pas configuré.");

  const res = await fetch(
    `${cfg.url}/storage/v1/object/upload/sign/${BUCKET_NAME}/${encodeStoragePath(filePath)}`,
    {
      method: "POST",
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Erreur Supabase Storage (upload sign): ${res.status} ${errText}`);
  }

  const data = (await res.json()) as { url?: string; token?: string };
  if (!data.url) {
    throw new Error("URL d'upload signée manquante dans la réponse Supabase.");
  }

  const fullUrl = data.url.startsWith("http")
    ? data.url
    : `${cfg.url}/storage/v1${data.url.startsWith("/") ? "" : "/"}${data.url}`;

  return { signedUrl: fullUrl, token: data.token ?? "" };
}

/**
 * Generates a temporary signed download/preview URL from the private bucket.
 */
export async function createSignedDownloadUrl(
  filePath: string,
  expiresInSeconds = 600
): Promise<string> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error("Supabase n'est pas configuré.");

  const res = await fetch(
    `${cfg.url}/storage/v1/object/sign/${BUCKET_NAME}/${encodeStoragePath(filePath)}`,
    {
      method: "POST",
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ expiresIn: expiresInSeconds }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Erreur Supabase Storage (download sign): ${res.status} ${errText}`);
  }

  const data = (await res.json()) as { signedURL?: string; signedUrl?: string };
  const raw = data.signedURL || data.signedUrl;
  if (!raw) {
    throw new Error("URL signée de téléchargement manquante.");
  }

  return raw.startsWith("http")
    ? raw
    : `${cfg.url}/storage/v1${raw.startsWith("/") ? "" : "/"}${raw}`;
}

export async function deleteStorageObject(filePath: string): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg) return;

  await fetch(
    `${cfg.url}/storage/v1/object/${BUCKET_NAME}/${encodeStoragePath(filePath)}`,
    {
      method: "DELETE",
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
      },
    }
  );
}

export async function listApprovedAnnales(): Promise<AnnaleDbRow[]> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error("Supabase n'est pas configuré.");

  const res = await fetch(
    `${cfg.url}/rest/v1/annales?status=eq.approved&order=created_at.desc&limit=500`,
    {
      method: "GET",
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        Accept: "application/json",
      },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Erreur Supabase Postgres (list): ${res.status} ${errText}`);
  }

  return (await res.json()) as AnnaleDbRow[];
}

export async function getAnnaleById(id: string): Promise<AnnaleDbRow | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error("Supabase n'est pas configuré.");

  const res = await fetch(
    `${cfg.url}/rest/v1/annales?id=eq.${encodeURIComponent(id)}&limit=1`,
    {
      method: "GET",
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        Accept: "application/json",
      },
      cache: "no-store",
    }
  );

  if (!res.ok) return null;
  const rows = (await res.json()) as AnnaleDbRow[];
  return rows[0] ?? null;
}

export async function insertAnnale(payload: {
  title: string;
  year: string;
  major: string;
  semester: string;
  subject: string;
  academic_year: string;
  doc_type: AnnaleDocType;
  file_path: string;
  file_name: string;
  file_mime: string;
  file_size: number;
  author_display: string;
  submitted_by: string;
}): Promise<AnnaleDbRow> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error("Supabase n'est pas configuré.");

  const res = await fetch(`${cfg.url}/rest/v1/annales`, {
    method: "POST",
    headers: {
      apikey: cfg.serviceKey,
      Authorization: `Bearer ${cfg.serviceKey}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      ...payload,
      status: "pending",
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Erreur Supabase Postgres (insert): ${res.status} ${errText}`);
  }

  const rows = (await res.json()) as AnnaleDbRow[];
  if (!rows[0]) {
    throw new Error("Insertion annale réussie mais aucune ligne retournée.");
  }
  return rows[0];
}

export async function updateAnnaleStatus(
  id: string,
  status: AnnaleStatus,
  rejectionReason?: string | null
): Promise<AnnaleDbRow | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error("Supabase n'est pas configuré.");

  const res = await fetch(
    `${cfg.url}/rest/v1/annales?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        status,
        rejection_reason: rejectionReason ?? null,
        reviewed_at: new Date().toISOString(),
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Erreur Supabase Postgres (patch): ${res.status} ${errText}`);
  }

  const rows = (await res.json()) as AnnaleDbRow[];
  return rows[0] ?? null;
}

export async function sendDiscordAnnaleModeration(
  annale: AnnaleDbRow,
  origin: string,
  previewUrl: string
): Promise<void> {
  const webhookUrl =
    process.env.DISCORD_ANNALES_WEBHOOK_URL?.trim() ||
    process.env.DISCORD_SUGGESTIONS_WEBHOOK_URL?.trim();
  if (!webhookUrl) return;

  const approveSig = signModerationToken(annale.id, "approve");
  const rejectSig = signModerationToken(annale.id, "reject");

  const approveUrl = `${origin}/api/annales/moderate?id=${encodeURIComponent(annale.id)}&action=approve&sig=${encodeURIComponent(approveSig)}`;
  const rejectUrl = `${origin}/api/annales/moderate?id=${encodeURIComponent(annale.id)}&action=reject&sig=${encodeURIComponent(rejectSig)}`;

  const docMeta = DOC_TYPE_META[annale.doc_type];
  const fileDesc = `${annale.file_name} (${getFileFormatLabel(annale.file_mime)}, ${formatFileSize(annale.file_size)})`;

  const embed = {
    title: `📄 Nouvelle annale en attente — ${annale.title}`,
    color: 0xf28c00,
    fields: [
      {
        name: "Cursus",
        value: `${annale.year} · ${annale.major} · ${annale.semester}`,
        inline: true,
      },
      { name: "Matière", value: annale.subject, inline: true },
      {
        name: "Type & Année",
        value: `${docMeta.label} (${annale.academic_year})`,
        inline: true,
      },
      {
        name: "Déposé par",
        value: `${annale.submitted_by} (affiché : ${annale.author_display})`,
        inline: true,
      },
      { name: "Fichier", value: fileDesc, inline: false },
      {
        name: "Actions de modération",
        value: [
          `👁️ [Aperçu du fichier (valide 7 jours)](${previewUrl})`,
          `✅ [Approuver et publier](${approveUrl})`,
          `❌ [Refuser et supprimer](${rejectUrl})`,
        ].join("\n"),
        inline: false,
      },
    ],
    timestamp: new Date().toISOString(),
    footer: { text: `ENT ISEN · ID ${annale.id}` },
  };

  await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "ENT ISEN Annales",
      embeds: [embed],
    }),
  });
}
