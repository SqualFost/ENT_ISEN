/**
 * Zero-dependency browser utility that converts one or more images (JPG, PNG, WebP)
 * into a single multi-page PDF using native Canvas JPEG encoding + PDF 1.4 /DCTDecode.
 *
 * Each page is sized proportionally (max 595 pt width = A4 width) and large phone photos
 * are downscaled to max 1800px so even 10-page exams stay crisp and well under 10 Mo.
 */

export interface PdfImageInput {
  jpegBytes: Uint8Array;
  width: number;
  height: number;
}

const MAX_IMAGE_DIMENSION = 1800;
const JPEG_QUALITY = 0.84;
const PDF_TARGET_WIDTH_PT = 595; // Standard A4 width in PDF points (72 dpi)

function encodeAscii(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Pure function: builds a valid multi-page PDF 1.4 binary from an array of JPEG images.
 * Testable in Node/Vitest without DOM APIs.
 */
export function buildPdfFromJpegs(images: PdfImageInput[]): Uint8Array {
  if (images.length === 0) {
    throw new Error("Au moins une image est requise pour générer un PDF.");
  }

  const chunks: Uint8Array[] = [];
  let cursor = 0;

  const push = (bytes: Uint8Array) => {
    chunks.push(bytes);
    cursor += bytes.length;
  };
  const pushStr = (str: string) => push(encodeAscii(str));

  // Header + binary comment
  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  // Object numbering:
  // 1 = Catalog
  // 2 = Pages
  // For each image i (0..n-1):
  //   pageObjId    = 3 + i * 3
  //   contentObjId = 4 + i * 3
  //   imageObjId   = 5 + i * 3
  const totalObjects = 2 + images.length * 3;
  const offsets: number[] = new Array(totalObjects + 1).fill(0);

  const pageIds = images.map((_, i) => 3 + i * 3);

  // 1: Catalog
  offsets[1] = cursor;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  offsets[2] = cursor;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${images.length} >>\nendobj\n`
  );

  images.forEach((img, i) => {
    const pageId = 3 + i * 3;
    const contentId = 4 + i * 3;
    const imageId = 5 + i * 3;

    const safeW = Math.max(1, Math.round(img.width));
    const safeH = Math.max(1, Math.round(img.height));
    const pageW = PDF_TARGET_WIDTH_PT;
    const pageH = Math.max(
      1,
      Math.round((safeH / safeW) * PDF_TARGET_WIDTH_PT * 100) / 100
    );

    // Page object
    offsets[pageId] = cursor;
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );

    // Content stream drawing /Im0 across full page
    const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets[contentId] = cursor;
    pushStr(
      `${contentId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
    );

    // Image XObject (raw JPEG DCTDecode)
    offsets[imageId] = cursor;
    pushStr(
      `${imageId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${safeW} /Height ${safeH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpegBytes.length} >>\nstream\n`
    );
    push(img.jpegBytes);
    pushStr("\nendstream\nendobj\n");
  });

  // Cross-reference table
  const xrefStart = cursor;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr("0000000000 65535 f \n");
  for (let objId = 1; objId <= totalObjects; objId++) {
    const padded = String(offsets[objId]).padStart(10, "0");
    pushStr(`${padded} 00000 n \n`);
  }

  // Trailer
  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );

  return concatBytes(chunks);
}

async function fileToNormalizedJpeg(file: File): Promise<PdfImageInput> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error(`Impossible de lire l'image « ${file.name} ».`));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Contexte Canvas indisponible dans le navigateur.");
    }

    // White background so transparent PNGs render cleanly in PDF
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) =>
          b
            ? resolve(b)
            : reject(new Error(`Conversion JPEG impossible pour ${file.name}.`)),
        "image/jpeg",
        JPEG_QUALITY
      );
    });

    const buffer = await blob.arrayBuffer();
    return {
      jpegBytes: new Uint8Array(buffer),
      width: targetW,
      height: targetH,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Yields control to the main thread between heavy image conversions
 * so multi-photo PDF encoding does not block user input (>50ms long tasks).
 */
async function yieldToMain(): Promise<void> {
  const sched = (
    globalThis as typeof globalThis & {
      scheduler?: { yield?: () => Promise<void> };
    }
  ).scheduler;
  if (typeof sched?.yield === "function") {
    await sched.yield();
    return;
  }
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

/**
 * Browser helper: converts an ordered list of image Files into a single PDF File.
 */
export async function mergeImagesToPdfFile(
  imageFiles: File[],
  outputBaseName = "annale"
): Promise<File> {
  const normalized: PdfImageInput[] = [];
  for (let i = 0; i < imageFiles.length; i++) {
    if (i > 0) {
      await yieldToMain();
    }
    normalized.push(await fileToNormalizedJpeg(imageFiles[i]));
  }
  const pdfBytes = buildPdfFromJpegs(normalized);
  const safeBase = outputBaseName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  const fileName = `${safeBase || "annale"}.pdf`;
  const pdfBuffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength
  ) as ArrayBuffer;
  return new File([pdfBuffer], fileName, { type: "application/pdf" });
}
