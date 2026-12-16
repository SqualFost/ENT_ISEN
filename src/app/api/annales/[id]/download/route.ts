import { NextResponse } from "next/server";
import {
  createSignedDownloadUrl,
  getAnnaleById,
  isSupabaseConfigured,
} from "@/lib/annales-server";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Stockage des annales non configuré." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  if (!id || id.length > 80) {
    return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 });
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
    return NextResponse.redirect(signedUrl, 302);
  } catch (err) {
    console.error("[annales download]", err);
    return NextResponse.json(
      { error: "Impossible de générer le lien de téléchargement." },
      { status: 502 }
    );
  }
}
