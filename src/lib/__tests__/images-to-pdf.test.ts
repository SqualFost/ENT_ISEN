import { describe, expect, it } from "vitest";
import { buildPdfFromJpegs } from "@/lib/images-to-pdf";

describe("buildPdfFromJpegs", () => {
  it("builds a valid multi-page PDF with header, page count, xref, and EOF", () => {
    const fakeJpeg1 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const fakeJpeg2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x12, 0xff, 0xd9]);

    const pdf = buildPdfFromJpegs([
      { jpegBytes: fakeJpeg1, width: 1200, height: 1600 },
      { jpegBytes: fakeJpeg2, width: 1600, height: 1200 },
    ]);

    const text = new TextDecoder("latin1").decode(pdf);
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text).toContain("/Count 2");
    expect(text).toContain("/Kids [3 0 R 6 0 R]");
    expect(text).toContain("/Subtype /Image");
    expect(text).toContain("/Filter /DCTDecode");
    expect(text).toContain("xref\n0 9\n");
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("throws when called with an empty image list", () => {
    expect(() => buildPdfFromJpegs([])).toThrow();
  });
});
