import { NextResponse } from "next/server";

const MAX_MESSAGE_LEN = 2000;
const MIN_MESSAGE_LEN = 4;
const RATE_WINDOW_MS = 10 * 60_000;
const RATE_MAX_REQUESTS = 5;

const rateBuckets = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (rateBuckets.get(ip) ?? []).filter(
    (ts) => now - ts < RATE_WINDOW_MS
  );
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(ip, recent);
    return true;
  }
  recent.push(now);
  rateBuckets.set(ip, recent);
  return false;
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

interface SuggestionPayload {
  kind?: unknown;
  page?: unknown;
  message?: unknown;
  contact?: unknown;
  device?: unknown;
  website?: unknown; // honeypot
}

export async function POST(request: Request) {
  let body: SuggestionPayload;
  try {
    body = (await request.json()) as SuggestionPayload;
  } catch {
    return NextResponse.json(
      { error: "Requête JSON invalide." },
      { status: 400 }
    );
  }

  // Honeypot triggered -> pretend success without forwarding to Discord
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return NextResponse.json({ ok: true });
  }

  const kind = body.kind === "bug" ? "bug" : "suggestion";
  const page =
    typeof body.page === "string" && body.page.trim()
      ? body.page.trim().slice(0, 60)
      : "Général";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const contact =
    typeof body.contact === "string" ? body.contact.trim().slice(0, 100) : "";
  const device =
    typeof body.device === "string" ? body.device.trim().slice(0, 80) : "";

  if (message.length < MIN_MESSAGE_LEN) {
    return NextResponse.json(
      { error: "Merci d'écrire au moins quelques mots avant d'envoyer." },
      { status: 400 }
    );
  }

  if (message.length > MAX_MESSAGE_LEN) {
    return NextResponse.json(
      { error: `Le message ne doit pas dépasser ${MAX_MESSAGE_LEN} caractères.` },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { error: "Trop de retours envoyés récemment. Réessaie dans quelques minutes." },
      { status: 429 }
    );
  }

  const webhookUrl = process.env.DISCORD_SUGGESTIONS_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return NextResponse.json(
      {
        error:
          "Le canal de suggestions n'est pas encore configuré sur ce serveur.",
      },
      { status: 503 }
    );
  }

  const isBug = kind === "bug";
  const embed = {
    title: isBug
      ? "🐛 Signalement de bug — ENT ISEN"
      : "💡 Nouvelle suggestion — ENT ISEN",
    description: message,
    color: isBug ? 0xe70021 : 0x5856d6,
    fields: [
      { name: "Page", value: page, inline: true },
      { name: "Auteur", value: contact || "Anonyme", inline: true },
      ...(device ? [{ name: "Appareil", value: device, inline: true }] : []),
    ],
    timestamp: new Date().toISOString(),
    footer: { text: "ENT ISEN Méditerranée" },
  };

  try {
    const discordRes = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "ENT ISEN Feedback",
        embeds: [embed],
      }),
    });

    if (!discordRes.ok) {
      return NextResponse.json(
        { error: "Impossible de transmettre ton retour pour le moment." },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Erreur réseau lors de l'envoi. Réessaie dans un instant." },
      { status: 502 }
    );
  }
}
