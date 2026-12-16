import { NextResponse } from "next/server";
import {
  createSignedDownloadUrl,
  getAnnaleById,
  isSupabaseConfigured,
  verifyAnnaleDownloadToken,
  verifyIsenRequestAuth,
} from "@/lib/annales-server";
import { createRateLimiter, getClientIp } from "@/lib/rate-limit";

const downloadLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  maxRequests: 60,
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || id.length > 80) {
    return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 });
  }

  const ip = getClientIp(req);
  if (downloadLimiter.isRateLimited(ip)) {
    return NextResponse.json(
      { error: "Trop de téléchargements rapprochés. Patiente un instant." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(req.url);
  const sig = searchParams.get("sig")?.trim() ?? "";
  const expRaw = searchParams.get("exp")?.trim() ?? "";
  const expNum = expRaw ? Number(expRaw) : NaN;

  const hasValidSignedLink =
    Boolean(sig && expRaw) && verifyAnnaleDownloadToken(id, sig, expNum);

  if (!hasValidSignedLink) {
    const auth = await verifyIsenRequestAuth(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Stockage des annales non configuré." },
      { status: 503 }
    );
  }

  try {
    const annale = await getAnnaleById(id);
    if (!annale || annale.status !== "approved") {
      return NextResponse.json(
        { error: "Annale introuvable ou non publiée." },
        { status: 404 }
      );
    }

    const signedUrl = await createSignedDownloadUrl(annale.file_path, 600);
    const res = NextResponse.redirect(signedUrl, 302);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  } catch (err) {
    console.error("[annales download]", err);
    return NextResponse.json(
      { error: "Impossible de générer le lien de téléchargement." },
      { status: 502 }
    );
  }
}
