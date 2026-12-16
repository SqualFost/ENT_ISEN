import {
  DOC_TYPE_META,
  formatFileSize,
  getFileFormatLabel,
} from "@/lib/annales-types";
import {
  deleteDiscordAnnaleMessage,
  deleteStorageObject,
  getAnnaleById,
  isSupabaseConfigured,
  updateAnnaleStatus,
  verifyModerationToken,
} from "@/lib/annales-server";

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderHtmlPage(title: string, bodyHtml: string, status = 200): Response {
  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(title)} — ENT ISEN Modération</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f5f5f7;
      color: #15161a;
    }
    @media (prefers-color-scheme: dark) {
      body { background: #000000; color: #f5f5f7; }
      .card { background: #1c1c1e !important; border-color: #38383a !important; }
      .meta { background: #2c2c2e !important; }
      .muted { color: #a1a1a6 !important; }
      textarea { background: #2c2c2e !important; color: #f5f5f7 !important; border-color: #48484a !important; }
    }
    .card {
      width: 100%;
      max-width: 480px;
      background: #ffffff;
      border: 1px solid #e5e5ea;
      border-radius: 16px;
      padding: 24px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.08);
    }
    h1 { margin: 0 0 8px; font-size: 20px; line-height: 1.3; }
    p { margin: 0 0 16px; font-size: 14px; line-height: 1.5; }
    .muted { color: #636366; }
    .meta {
      background: #f2f2f7;
      border-radius: 12px;
      padding: 14px;
      margin: 16px 0;
      font-size: 13px;
      line-height: 1.6;
    }
    .meta strong { display: inline-block; min-width: 96px; }
    textarea {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid #d1d1d6;
      border-radius: 10px;
      padding: 10px 12px;
      font: inherit;
      font-size: 14px;
      margin-bottom: 14px;
      resize: vertical;
    }
    button {
      width: 100%;
      height: 44px;
      border: 0;
      border-radius: 10px;
      font: inherit;
      font-size: 15px;
      font-weight: 600;
      color: #ffffff;
      cursor: pointer;
    }
    .btn-approve { background: #1f8a3e; }
    .btn-approve:hover { background: #187232; }
    .btn-reject { background: #e70021; }
    .btn-reject:hover { background: #c5001c; }
    .badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      margin-bottom: 10px;
    }
    .badge-ok { background: #e2f5e7; color: #1c6b32; }
    .badge-err { background: #fde7ea; color: #b5001a; }
  </style>
</head>
<body>
  <main class="card">
    ${bodyHtml}
  </main>
</body>
</html>`;

  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function parseAction(raw: string | null): "approve" | "reject" | null {
  if (raw === "approve" || raw === "reject") return raw;
  return null;
}

/**
 * GET renders a 1-click confirmation page (never mutates on GET!)
 * so Discord's link-preview crawler cannot accidentally approve or delete an annale.
 */
export async function GET(req: Request) {
  if (!isSupabaseConfigured()) {
    return renderHtmlPage(
      "Configuration manquante",
      `<h1>Stockage non configuré</h1><p class="muted">Les variables Supabase ne sont pas configurées sur le serveur.</p>`,
      503
    );
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id")?.trim() ?? "";
  const action = parseAction(searchParams.get("action"));
  const sig = searchParams.get("sig")?.trim() ?? "";
  const expRaw = searchParams.get("exp")?.trim() ?? "";
  const exp = expRaw ? Number(expRaw) : undefined;

  if (!id || !action || !verifyModerationToken(id, action, sig, exp)) {
    return renderHtmlPage(
      "Lien invalide",
      `<span class="badge badge-err">Accès refusé</span><h1>Lien de modération invalide ou expiré</h1><p class="muted">La signature de ce lien est invalide, incomplète ou expirée.</p>`,
      403
    );
  }

  const annale = await getAnnaleById(id);
  if (!annale) {
    return renderHtmlPage(
      "Introuvable",
      `<span class="badge badge-err">404</span><h1>Annale introuvable</h1><p class="muted">Cette soumission n'existe plus dans la base.</p>`,
      404
    );
  }

  if (annale.status === "approved") {
    return renderHtmlPage(
      "Déjà approuvée",
      `<span class="badge badge-ok">Déjà publiée</span><h1>${escapeHtml(annale.title)}</h1><p class="muted">Cette annale a déjà été approuvée et est visible sur l'ENT.</p>`
    );
  }

  if (annale.status === "rejected") {
    return renderHtmlPage(
      "Déjà refusée",
      `<span class="badge badge-err">Déjà refusée</span><h1>${escapeHtml(annale.title)}</h1><p class="muted">Cette annale a déjà été refusée et son fichier a été supprimé.</p>`
    );
  }

  const docMeta = DOC_TYPE_META[annale.doc_type];
  const isApprove = action === "approve";

  return renderHtmlPage(
    isApprove ? "Confirmer la publication" : "Confirmer le refus",
    `
      <span class="badge ${isApprove ? "badge-ok" : "badge-err"}">
        ${isApprove ? "Validation d'annale" : "Refus d'annale"}
      </span>
      <h1>${escapeHtml(annale.title)}</h1>
      <p class="muted">
        ${
          isApprove
            ? "Confirme la publication de cette annale pour qu'elle devienne visible sur l'ENT."
            : "Confirme le refus : le fichier sera immédiatement supprimé du stockage Supabase."
        }
      </p>
      <div class="meta">
        <div><strong>Cursus :</strong> ${escapeHtml(`${annale.year} · ${annale.major} · ${annale.semester}`)}</div>
        <div><strong>Matière :</strong> ${escapeHtml(annale.subject)}</div>
        <div><strong>Type :</strong> ${escapeHtml(`${docMeta.label} (${annale.academic_year})`)}</div>
        <div><strong>Fichier :</strong> ${escapeHtml(`${annale.file_name} (${getFileFormatLabel(annale.file_mime)}, ${formatFileSize(annale.file_size)})`)}</div>
        <div><strong>Déposé par :</strong> ${escapeHtml(`${annale.submitted_by} (affiché : ${annale.author_display})`)}</div>
      </div>
      <form method="POST" action="/api/annales/moderate">
        <input type="hidden" name="id" value="${escapeHtml(id)}" />
        <input type="hidden" name="action" value="${escapeHtml(action)}" />
        <input type="hidden" name="sig" value="${escapeHtml(sig)}" />
        ${expRaw ? `<input type="hidden" name="exp" value="${escapeHtml(expRaw)}" />` : ""}
        ${
          !isApprove
            ? `<label for="reason" style="display:block;font-size:13px;font-weight:600;margin-bottom:6px;">Motif du refus (optionnel)</label>
               <textarea id="reason" name="reason" rows="2" maxlength="300" placeholder="Ex. Doublon, fichier illisible, hors-sujet..."></textarea>`
            : ""
        }
        <button type="submit" class="${isApprove ? "btn-approve" : "btn-reject"}">
          ${isApprove ? "✅ Confirmer et publier" : "❌ Confirmer le refus et supprimer le fichier"}
        </button>
      </form>
    `
  );
}

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return renderHtmlPage(
      "Configuration manquante",
      `<h1>Stockage non configuré</h1>`,
      503
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return renderHtmlPage(
      "Requête invalide",
      `<h1>Requête invalide</h1>`,
      400
    );
  }

  const id = String(formData.get("id") ?? "").trim();
  const action = parseAction(String(formData.get("action") ?? ""));
  const sig = String(formData.get("sig") ?? "").trim();
  const expRaw = String(formData.get("exp") ?? "").trim();
  const exp = expRaw ? Number(expRaw) : undefined;
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);

  if (!id || !action || !verifyModerationToken(id, action, sig, exp)) {
    return renderHtmlPage(
      "Lien invalide",
      `<span class="badge badge-err">Accès refusé</span><h1>Signature invalide ou expirée</h1>`,
      403
    );
  }

  const annale = await getAnnaleById(id);
  if (!annale) {
    return renderHtmlPage(
      "Introuvable",
      `<span class="badge badge-err">404</span><h1>Annale introuvable</h1>`,
      404
    );
  }

  if (annale.status !== "pending") {
    return renderHtmlPage(
      "Déjà traité",
      `<h1>Déjà traité</h1><p class="muted">Statut actuel : <strong>${escapeHtml(annale.status)}</strong>.</p>`
    );
  }

  try {
    if (action === "approve") {
      await updateAnnaleStatus(id, "approved");
      await deleteDiscordAnnaleMessage(annale.discord_message_id);
      return renderHtmlPage(
        "Annale publiée",
        `<span class="badge badge-ok">Publiée</span><h1>Annale approuvée !</h1><p class="muted"><strong>${escapeHtml(annale.title)}</strong> est maintenant visible sur l'ENT pour le cursus ${escapeHtml(`${annale.year} · ${annale.major}`)}.</p>`
      );
    }

    await deleteStorageObject(annale.file_path);
    await updateAnnaleStatus(id, "rejected", reason || null);
    await deleteDiscordAnnaleMessage(annale.discord_message_id);
    return renderHtmlPage(
      "Annale refusée",
      `<span class="badge badge-err">Refusée &amp; supprimée</span><h1>Annale refusée</h1><p class="muted"><strong>${escapeHtml(annale.title)}</strong> a été refusée et son fichier a été supprimé du stockage Supabase.</p>`
    );
  } catch (err) {
    console.error("[annales moderate POST]", err);
    return renderHtmlPage(
      "Erreur serveur",
      `<span class="badge badge-err">Erreur</span><h1>Impossible d'appliquer l'action</h1><p class="muted">Une erreur est survenue lors de la mise à jour Supabase. Réessaie dans un instant.</p>`,
      502
    );
  }
}
