import crypto from "crypto";
import {
  ALLOWED_ANNALE_MIMES,
  DOC_TYPE_META,
  MAX_ANNALE_FILE_BYTES,
  formatFileSize,
  getFileFormatLabel,
  type AnnaleDbRow,
  type AnnaleDocType,
  type AnnaleStatus,
} from "./annales-types";

const BUCKET_NAME = "annales";
const MODERATION_LINK_TTL_SECONDS = 14 * 24 * 3600; // 14 days
const DOWNLOAD_LINK_TTL_SECONDS = 3600; // 1 hour
const AUTH_VERIFY_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_AUTH_CACHE_ENTRIES = 512;

const TOKEN_FORMAT_RE = /^[A-Za-z0-9._:-]{4,256}$/;
const PENDING_PATH_RE =
  /^pending\/\d{10,15}-[0-9a-f]{12}-[a-zA-Z0-9._-]{1,80}$/;

const verifiedTokenCache = new Map<string, number>();

export function clearVerifiedIsenTokenCache(): void {
  verifiedTokenCache.clear();
}

export function isValidPendingAnnalePath(filePath: string): boolean {
  return PENDING_PATH_RE.test(filePath) && !filePath.includes("..");
}

function getSupabaseConfig(): { url: string; serviceKey: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return { url, serviceKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function resolveTrustedAppOrigin(req: Request): string {
  const configured =
    process.env.APP_ORIGIN?.trim() ||
    process.env.NEXT_PUBLIC_APP_ORIGIN?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();
  if (vercelHost) {
    return `https://${vercelHost.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  return new URL(req.url).origin;
}

function resolveServerIsenApiBaseUrl(req: Request): string {
  const raw =
    process.env.ISEN_API_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_ISEN_API_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_ISEN_API_URL?.trim() ||
    "http://localhost:8080/v1";
  const cleaned = raw.replace(/\/+$/, "");
  if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
    return cleaned;
  }
  const origin = resolveTrustedAppOrigin(req);
  return `${origin}${cleaned.startsWith("/") ? "" : "/"}${cleaned}`;
}

export function extractRequestIsenToken(req: Request): string | null {
  const headerToken =
    req.headers.get("Token")?.trim() || req.headers.get("token")?.trim();
  if (headerToken) return headerToken;

  const authHeader = req.headers.get("Authorization")?.trim();
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  return null;
}

export type IsenAuthCheckResult =
  | { ok: true; token: string }
  | { ok: false; status: 401 | 502; error: string };

/**
 * Verifies that the incoming Next.js API request carries an active WebAurion
 * session token validated against `API_ISEN` (`/v1/session` with fallback to `/v1/absences`).
 */
export async function verifyIsenRequestAuth(
  req: Request
): Promise<IsenAuthCheckResult> {
  const token = extractRequestIsenToken(req);
  if (!token || !TOKEN_FORMAT_RE.test(token)) {
    return {
      ok: false,
      status: 401,
      error: "Connecte-toi avec ton compte WebAurion pour accéder aux annales.",
    };
  }

  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const now = Date.now();
  const cachedUntil = verifiedTokenCache.get(tokenHash);
  if (cachedUntil && now < cachedUntil) {
    return { ok: true, token };
  }
  if (cachedUntil) {
    verifiedTokenCache.delete(tokenHash);
  }

  const apiBase = resolveServerIsenApiBaseUrl(req);

  try {
    let res = await fetch(`${apiBase}/session`, {
      method: "GET",
      headers: { Token: token, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    // Compatibility fallback if an older API_ISEN binary without /v1/session is running
    if (res.status === 404) {
      res = await fetch(`${apiBase}/absences`, {
        method: "GET",
        headers: { Token: token, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
    }

    if (res.ok) {
      if (verifiedTokenCache.size >= MAX_AUTH_CACHE_ENTRIES) {
        for (const [k, exp] of verifiedTokenCache.entries()) {
          if (now >= exp) verifiedTokenCache.delete(k);
        }
        while (verifiedTokenCache.size >= MAX_AUTH_CACHE_ENTRIES) {
          const oldest = verifiedTokenCache.keys().next().value;
          if (!oldest) break;
          verifiedTokenCache.delete(oldest);
        }
      }
      verifiedTokenCache.set(tokenHash, now + AUTH_VERIFY_CACHE_TTL_MS);
      return { ok: true, token };
    }

    if (res.status === 401 || res.status === 403 || res.status === 400) {
      return {
        ok: false,
        status: 401,
        error: "Ta session WebAurion a expiré. Reconnecte-toi.",
      };
    }

    return {
      ok: false,
      status: 502,
      error: "Impossible de vérifier ta session WebAurion pour le moment.",
    };
  } catch {
    return {
      ok: false,
      status: 502,
      error: "Serveur d'authentification WebAurion temporairement indisponible.",
    };
  }
}

function getModerationSecret(): string {
  return (
    process.env.ANNALES_MODERATION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    ""
  );
}

function timingSafeHexEqual(expected: string, actual: string): boolean {
  if (!expected || !actual || expected.length !== actual.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "utf8"),
      Buffer.from(actual, "utf8")
    );
  } catch {
    return false;
  }
}

export function signModerationToken(
  id: string,
  action: "approve" | "reject",
  exp?: number
): string {
  const secret = getModerationSecret();
  if (!secret) return "";
  const payload =
    exp !== undefined ? `${id}:${action}:${exp}` : `${id}:${action}`;
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function verifyModerationToken(
  id: string,
  action: "approve" | "reject",
  sig: string,
  exp?: number
): boolean {
  if (exp !== undefined) {
    if (!Number.isInteger(exp) || Date.now() > exp * 1000) {
      return false;
    }
  }
  const expected = signModerationToken(id, action, exp);
  return timingSafeHexEqual(expected, sig);
}

export function signAnnaleDownloadToken(id: string, exp: number): string {
  const secret = getModerationSecret();
  if (!secret) return "";
  return crypto
    .createHmac("sha256", secret)
    .update(`download:${id}:${exp}`)
    .digest("hex");
}

export function verifyAnnaleDownloadToken(
  id: string,
  sig: string,
  exp: number
): boolean {
  if (!Number.isInteger(exp) || Date.now() > exp * 1000) {
    return false;
  }
  const expected = signAnnaleDownloadToken(id, exp);
  return timingSafeHexEqual(expected, sig);
}

export function buildSignedAnnaleDownloadPath(
  id: string,
  ttlSeconds = DOWNLOAD_LINK_TTL_SECONDS
): string {
  const basePath = `/api/annales/${encodeURIComponent(id)}/download`;
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = signAnnaleDownloadToken(id, exp);
  if (!sig) return basePath;
  return `${basePath}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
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

export type PendingStorageCheckResult =
  | { ok: true; size: number | null; mime: string | null }
  | { ok: false; error: string };

/**
 * Verifies via Supabase Storage (`HEAD`) that the uploaded file exists under `pending/`,
 * does not exceed `MAX_ANNALE_FILE_BYTES`, and carries an allowed MIME type.
 * Automatically deletes oversized or invalid uploads from the bucket.
 */
export async function verifyPendingStorageObject(
  filePath: string
): Promise<PendingStorageCheckResult> {
  if (!isValidPendingAnnalePath(filePath)) {
    return { ok: false, error: "Chemin de fichier en attente invalide." };
  }

  const cfg = getSupabaseConfig();
  if (!cfg) throw new Error("Supabase n'est pas configuré.");

  const res = await fetch(
    `${cfg.url}/storage/v1/object/${BUCKET_NAME}/${encodeStoragePath(filePath)}`,
    {
      method: "HEAD",
      headers: {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
      },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    return {
      ok: false,
      error: "Le fichier téléversé est introuvable dans le stockage.",
    };
  }

  const rawLen = res.headers.get("content-length");
  const parsedSize = rawLen ? Number(rawLen) : null;
  if (
    parsedSize !== null &&
    (!Number.isFinite(parsedSize) ||
      parsedSize <= 0 ||
      parsedSize > MAX_ANNALE_FILE_BYTES)
  ) {
    await deleteStorageObject(filePath).catch(() => {});
    return {
      ok: false,
      error: "Le fichier téléversé dépasse la taille maximale autorisée (10 Mo).",
    };
  }

  const rawType = res.headers.get("content-type")?.split(";")[0]?.trim() || null;
  if (
    rawType &&
    rawType !== "application/octet-stream" &&
    !(ALLOWED_ANNALE_MIMES as readonly string[]).includes(rawType)
  ) {
    await deleteStorageObject(filePath).catch(() => {});
    return {
      ok: false,
      error: "Le format réel du fichier téléversé n'est pas autorisé.",
    };
  }

  return { ok: true, size: parsedSize, mime: rawType };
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

function getDiscordWebhookUrl(): string | null {
  const url =
    process.env.DISCORD_ANNALES_WEBHOOK_URL?.trim() ||
    process.env.DISCORD_SUGGESTIONS_WEBHOOK_URL?.trim();
  return url || null;
}

async function saveDiscordMessageId(
  id: string,
  messageId: string
): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg) return;

  try {
    await fetch(
      `${cfg.url}/rest/v1/annales?id=eq.${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: {
          apikey: cfg.serviceKey,
          Authorization: `Bearer ${cfg.serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ discord_message_id: messageId }),
      }
    );
  } catch {
    // Non-fatal if column hasn't been migrated yet
  }
}

export async function deleteDiscordAnnaleMessage(
  messageId: string | null | undefined
): Promise<void> {
  if (!messageId) return;
  const webhookUrl = getDiscordWebhookUrl();
  if (!webhookUrl) return;

  try {
    const parsed = new URL(webhookUrl);
    const threadId = parsed.searchParams.get("thread_id");
    const basePath = `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
    const deleteUrl = `${basePath}/messages/${encodeURIComponent(messageId)}${
      threadId ? `?thread_id=${encodeURIComponent(threadId)}` : ""
    }`;

    await fetch(deleteUrl, { method: "DELETE" });
  } catch (err) {
    console.error("[annales] Failed to delete Discord webhook message:", err);
  }
}

export async function sendDiscordAnnaleModeration(
  annale: AnnaleDbRow,
  origin: string,
  previewUrl: string
): Promise<void> {
  const webhookUrl = getDiscordWebhookUrl();
  if (!webhookUrl) return;

  const exp = Math.floor(Date.now() / 1000) + MODERATION_LINK_TTL_SECONDS;
  const approveSig = signModerationToken(annale.id, "approve", exp);
  const rejectSig = signModerationToken(annale.id, "reject", exp);

  const approveUrl = `${origin}/api/annales/moderate?id=${encodeURIComponent(annale.id)}&action=approve&exp=${exp}&sig=${encodeURIComponent(approveSig)}`;
  const rejectUrl = `${origin}/api/annales/moderate?id=${encodeURIComponent(annale.id)}&action=reject&exp=${exp}&sig=${encodeURIComponent(rejectSig)}`;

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

  // `?wait=true` asks Discord to return the created message JSON (including its `id`)
  // so we can automatically delete it from the channel once approved or rejected.
  const postUrl = `${webhookUrl}${webhookUrl.includes("?") ? "&" : "?"}wait=true`;
  const res = await fetch(postUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "ENT ISEN Annales",
      embeds: [embed],
    }),
  });

  if (res.ok) {
    const msg = (await res.json().catch(() => null)) as { id?: string } | null;
    if (msg?.id) {
      await saveDiscordMessageId(annale.id, msg.id);
    }
  }
}
