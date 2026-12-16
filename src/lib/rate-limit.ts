export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  maxBuckets?: number;
}

export interface RateLimiter {
  isRateLimited: (key: string) => boolean;
  reset: () => void;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/**
 * Bounded sliding-window rate limiter for Next.js API routes.
 * Automatically prunes expired buckets and evicts oldest entries when `maxBuckets`
 * is reached so long-lived Node servers never leak memory under IP spoofing.
 */
export function createRateLimiter({
  windowMs,
  maxRequests,
  maxBuckets = 2048,
}: RateLimiterOptions): RateLimiter {
  const buckets = new Map<string, number[]>();

  function prune(now: number) {
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else if (fresh.length !== timestamps.length) {
        buckets.set(key, fresh);
      }
    }
    while (buckets.size >= maxBuckets) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  }

  return {
    isRateLimited(key: string): boolean {
      const now = Date.now();
      const existing = buckets.get(key);
      if (!existing && buckets.size >= maxBuckets) {
        prune(now);
      }

      const recent = (existing ?? []).filter((ts) => now - ts < windowMs);
      if (recent.length >= maxRequests) {
        buckets.set(key, recent);
        return true;
      }

      recent.push(now);
      // Re-insert so recently active keys move to the end of Map iteration order
      buckets.delete(key);
      buckets.set(key, recent);
      return false;
    },
    reset() {
      buckets.clear();
    },
  };
}
