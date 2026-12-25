import { NextResponse } from "next/server";

export const FETCH_METADATA_VARY =
  "Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site";

const VARY_HEADERS = [
  "Sec-Fetch-Dest",
  "Sec-Fetch-Mode",
  "Sec-Fetch-Site",
] as const;

const ALLOWED_FETCH_SITES = new Set(["same-origin", "same-site", "none"]);

/**
 * Validates the `Sec-Fetch-Site` Fetch Metadata request header to reject
 * cross-site browser requests while allowing `same-origin`, `same-site`,
 * `none`, and non-browser clients that omit the header.
 */
export function isAllowedFetchSite(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (!site) return true;
  return ALLOWED_FETCH_SITES.has(site);
}

/**
 * Ensures `Vary: Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site` is present
 * on the response without clobbering any existing `Vary` directives.
 */
export function withFetchMetadataVary<T extends Response>(response: T): T {
  const existing = response.headers.get("vary");
  if (!existing) {
    response.headers.set("vary", FETCH_METADATA_VARY);
    return response;
  }

  const present = new Set(
    existing
      .split(",")
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean)
  );
  const missing = VARY_HEADERS.filter(
    (header) => !present.has(header.toLowerCase())
  );
  if (missing.length > 0) {
    response.headers.set("vary", `${existing}, ${missing.join(", ")}`);
  }
  return response;
}

/**
 * Wraps an API route handler with a Fetch Metadata (`Sec-Fetch-Site`) guard
 * that runs before authentication/business logic, rejects disallowed cross-site
 * requests with HTTP 403, and always appends the Fetch Metadata `Vary` header.
 */
export function withFetchMetadataGuard(
  handler: (req: Request) => Promise<Response>
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    if (!isAllowedFetchSite(req)) {
      return withFetchMetadataVary(
        NextResponse.json(
          { error: "Requête cross-site non autorisée." },
          { status: 403 }
        )
      );
    }

    const response = await handler(req);
    return withFetchMetadataVary(response);
  };
}
