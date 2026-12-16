import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  formatFileSize,
  getFileFormatLabel,
  getYearRank,
} from "@/lib/annales-types";
import {
  signModerationToken,
  verifyModerationToken,
} from "@/lib/annales-server";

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
});
