import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatFileSize,
  getFileFormatLabel,
  getYearRank,
} from "@/lib/annales-types";
import {
  buildSignedAnnaleDownloadPath,
  clearVerifiedIsenTokenCache,
  isValidPendingAnnalePath,
  signAnnaleDownloadToken,
  signModerationToken,
  verifyAnnaleDownloadToken,
  verifyIsenRequestAuth,
  verifyModerationToken,
} from "@/lib/annales-server";
import { createRateLimiter } from "@/lib/rate-limit";
import { GET as getAnnales, POST as postAnnale } from "@/app/api/annales/route";
import { POST as postUploadUrl } from "@/app/api/annales/upload-url/route";
import { GET as getDownload } from "@/app/api/annales/[id]/download/route";
import { POST as postSuggestion } from "@/app/api/suggestions/route";

describe("annales helpers", () => {
  it("computes academic year ranks consistently", () => {
    expect(getYearRank("N1")).toBe(1);
    expect(getYearRank("N2")).toBe(2);
    expect(getYearRank("N3")).toBe(3);
    expect(getYearRank("ISEN4")).toBe(4);
    expect(getYearRank("ISENA4")).toBe(4);
    expect(getYearRank("ISEN5")).toBe(5);
    expect(getYearRank(undefined)).toBe(5);
  });

  it("formats file sizes in French Ko / Mo", () => {
    expect(formatFileSize(0)).toBe("0 Ko");
    expect(formatFileSize(512)).toBe("1 Ko");
    expect(formatFileSize(380_000)).toBe("371 Ko");
    expect(formatFileSize(1_572_864)).toBe("1,5 Mo");
  });

  it("returns readable format labels from MIME types", () => {
    expect(getFileFormatLabel("application/pdf")).toBe("PDF");
    expect(getFileFormatLabel("image/jpeg")).toBe("JPG");
    expect(getFileFormatLabel("image/png")).toBe("PNG");
    expect(getFileFormatLabel("image/webp")).toBe("WebP");
    expect(getFileFormatLabel("application/octet-stream")).toBe("Fichier");
  });
});

describe("annales moderation HMAC signatures", () => {
  const prevSecret = process.env.ANNALES_MODERATION_SECRET;

  beforeEach(() => {
    process.env.ANNALES_MODERATION_SECRET = "test-secret-for-vitest";
  });

  afterEach(() => {
    if (prevSecret === undefined) {
      delete process.env.ANNALES_MODERATION_SECRET;
    } else {
      process.env.ANNALES_MODERATION_SECRET = prevSecret;
    }
  });

  it("verifies valid approve/reject tokens and rejects tampered ones", () => {
    const id = "550e8400-e29b-41d4-a716-446655440000";
    const approveSig = signModerationToken(id, "approve");
    const rejectSig = signModerationToken(id, "reject");

    expect(approveSig).toHaveLength(64);
    expect(approveSig).not.toBe(rejectSig);
    expect(verifyModerationToken(id, "approve", approveSig)).toBe(true);
    expect(verifyModerationToken(id, "reject", rejectSig)).toBe(true);

    // Cross-action or tampered signatures must fail
    expect(verifyModerationToken(id, "reject", approveSig)).toBe(false);
    expect(verifyModerationToken("other-id", "approve", approveSig)).toBe(false);
    expect(verifyModerationToken(id, "approve", "0".repeat(64))).toBe(false);
    expect(verifyModerationToken(id, "approve", "")).toBe(false);
  });

  it("enforces expiration on expiring moderation and download tokens", () => {
    const id = "550e8400-e29b-41d4-a716-446655440000";
    const futureExp = Math.floor(Date.now() / 1000) + 600;
    const pastExp = Math.floor(Date.now() / 1000) - 10;

    const futureModSig = signModerationToken(id, "approve", futureExp);
    const pastModSig = signModerationToken(id, "approve", pastExp);
    expect(verifyModerationToken(id, "approve", futureModSig, futureExp)).toBe(
      true
    );
    // Stripping `exp` from an expiring token must fail signature check
    expect(verifyModerationToken(id, "approve", futureModSig)).toBe(false);
    // Expired token must fail
    expect(verifyModerationToken(id, "approve", pastModSig, pastExp)).toBe(
      false
    );

    const dlSig = signAnnaleDownloadToken(id, futureExp);
    expect(verifyAnnaleDownloadToken(id, dlSig, futureExp)).toBe(true);
    expect(
      verifyAnnaleDownloadToken(
        id,
        signAnnaleDownloadToken(id, pastExp),
        pastExp
      )
    ).toBe(false);

    const signedPath = buildSignedAnnaleDownloadPath(id, 300);
    expect(signedPath).toContain(`/api/annales/${id}/download?exp=`);
    expect(signedPath).toContain("&sig=");
  });

  it("validates pending storage paths strictly and bounds rate limiter memory", () => {
    expect(
      isValidPendingAnnalePath("pending/1765912345678-a1b2c3d4e5f6-partiel.pdf")
    ).toBe(true);
    expect(isValidPendingAnnalePath("pending/../secret.pdf")).toBe(false);
    expect(isValidPendingAnnalePath("approved/file.pdf")).toBe(false);

    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      maxBuckets: 3,
    });
    expect(limiter.isRateLimited("1.1.1.1")).toBe(false);
    expect(limiter.isRateLimited("1.1.1.1")).toBe(false);
    expect(limiter.isRateLimited("1.1.1.1")).toBe(true);
    // Overflow maxBuckets without throwing
    expect(limiter.isRateLimited("2.2.2.2")).toBe(false);
    expect(limiter.isRateLimited("3.3.3.3")).toBe(false);
    expect(limiter.isRateLimited("4.4.4.4")).toBe(false);
  });
});

describe("authenticated /api/annales/* and /api/suggestions routes", () => {
  const originalFetch = globalThis.fetch;
  const prevSecret = process.env.ANNALES_MODERATION_SECRET;
  const prevSupaUrl = process.env.SUPABASE_URL;
  const prevSupaKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    clearVerifiedIsenTokenCache();
    process.env.ANNALES_MODERATION_SECRET = "test-route-secret";
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "supa-service-role-key";
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (prevSecret === undefined) delete process.env.ANNALES_MODERATION_SECRET;
    else process.env.ANNALES_MODERATION_SECRET = prevSecret;
    if (prevSupaUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevSupaUrl;
    if (prevSupaKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupaKey;
  });

  it("blocks unauthenticated GET/POST /api/annales, upload-url, and download with 401", async () => {
    const getRes = await getAnnales(new Request("http://localhost:3000/api/annales"));
    expect(getRes.status).toBe(401);

    const postRes = await postAnnale(
      new Request("http://localhost:3000/api/annales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Partiel" }),
      })
    );
    expect(postRes.status).toBe(401);

    const uploadRes = await postUploadUrl(
      new Request("http://localhost:3000/api/annales/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: "sujet.pdf",
          fileMime: "application/pdf",
          fileSize: 1024,
        }),
      })
    );
    expect(uploadRes.status).toBe(401);

    const dlRes = await getDownload(
      new Request("http://localhost:3000/api/annales/annale-1/download"),
      { params: Promise.resolve({ id: "annale-1" }) }
    );
    expect(dlRes.status).toBe(401);
  });

  it("allows authenticated WebAurion tokens (caching session check) and signed download links", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/v1/session")) {
        return new Response(JSON.stringify({ valid: true }), { status: 200 });
      }
      if (url.includes("/rest/v1/annales?status=eq.approved")) {
        return new Response(
          JSON.stringify([
            {
              id: "annale-42",
              title: "Partiel Archi",
              year: "ISEN4",
              major: "DEV_LOGICIEL",
              semester: "S7",
              subject: "Architecture Logicielle",
              academic_year: "2025-2026",
              doc_type: "sujet",
              file_path: "pending/1765912345678-a1b2c3d4e5f6-sujet.pdf",
              file_name: "sujet.pdf",
              file_mime: "application/pdf",
              file_size: 42000,
              author_display: "Camille",
              submitted_by: "Camille",
              status: "approved",
              rejection_reason: null,
              reviewed_at: null,
              created_at: "2026-01-10T10:00:00Z",
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes("/rest/v1/annales?id=eq.annale-42")) {
        return new Response(
          JSON.stringify([
            {
              id: "annale-42",
              status: "approved",
              file_path: "pending/1765912345678-a1b2c3d4e5f6-sujet.pdf",
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes("/storage/v1/object/sign/annales/")) {
        return new Response(
          JSON.stringify({
            signedURL: "/object/sign/annales/sujet.pdf?token=ok",
          }),
          { status: 200 }
        );
      }
      return new Response("Not Found", { status: 404 });
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const authCheck = await verifyIsenRequestAuth(
      new Request("http://localhost:3000/api/annales", {
        headers: { Token: "VALID_JSESSIONID_12345" },
      })
    );
    expect(authCheck.ok).toBe(true);

    // Second call uses in-memory cache without re-hitting /v1/session
    const listRes = await getAnnales(
      new Request("http://localhost:3000/api/annales", {
        headers: { Token: "VALID_JSESSIONID_12345" },
      })
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      items: Array<{ id: string; download_url?: string }>;
    };
    expect(listJson.items).toHaveLength(1);
    const downloadUrl = listJson.items[0].download_url!;
    expect(downloadUrl).toContain("sig=");

    // Signed download URL works directly in <a href> without needing custom headers
    const dlRes = await getDownload(
      new Request(`http://localhost:3000${downloadUrl}`),
      { params: Promise.resolve({ id: "annale-42" }) }
    );
    expect(dlRes.status).toBe(302);
    expect(dlRes.headers.get("location")).toContain(
      "https://example.supabase.co/storage/v1/object/sign/annales/sujet.pdf"
    );
  });

  it("handles honeypot and input validation on POST /api/suggestions", async () => {
    const honeyRes = await postSuggestion(
      new Request("http://localhost:3000/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "Spam bot payload",
          website: "https://spam.invalid",
        }),
      })
    );
    expect(honeyRes.status).toBe(200);
    expect(await honeyRes.json()).toEqual({ ok: true });

    const shortRes = await postSuggestion(
      new Request("http://localhost:3000/api/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "ab" }),
      })
    );
    expect(shortRes.status).toBe(400);
  });
});
