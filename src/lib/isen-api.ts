import type {
  Absence,
  ClassNotation,
  IsenApiErrorCode,
  LoginRequest,
  Notation,
  PersonalInformations,
  ScheduleEvent,
  ScheduleEventDetails,
} from "@/types/isen";

export * from "./swr-cache";

export const ISEN_API_BASE_URL = (
  process.env.NEXT_PUBLIC_ISEN_API_URL?.trim() || "http://localhost:8080/v1"
).replace(/\/+$/, "");

/**
 * Resolves the API base URL: uses explicit NEXT_PUBLIC_ISEN_API_URL when configured,
 * otherwise matches the current browser hostname on port 8080 so LAN/mobile clients work seamlessly.
 */
export function getIsenApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_ISEN_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined" && window.location?.hostname) {
    const protocol =
      window.location.protocol === "https:" ? "https:" : "http:";
    return `${protocol}//${window.location.hostname}:8080/v1`;
  }
  return ISEN_API_BASE_URL;
}

export const DEFAULT_TIMEOUT_MS = 60_000;

export class IsenApiError extends Error {
  readonly status: number;
  readonly code: IsenApiErrorCode;

  constructor(
    status: number,
    code: IsenApiErrorCode,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "IsenApiError";
    this.status = status;
    this.code = code;
    Object.setPrototypeOf(this, IsenApiError.prototype);
  }
}

function isTimeoutOrAbortError(err: unknown): boolean {
  if (typeof err !== "object" || err === null || !("name" in err)) {
    return false;
  }
  const name = (err as { name: unknown }).name;
  return name === "TimeoutError" || name === "AbortError";
}

type JsonParseResult = { ok: true; value: unknown } | { ok: false };

function safeParseJson(text: string): JsonParseResult {
  if (!text || !text.trim()) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

function extractErrorMessage(
  parsed: unknown,
  rawText: string,
  fallback: string
): string {
  if (
    parsed !== null &&
    typeof parsed === "object" &&
    "error" in parsed &&
    typeof (parsed as { error: unknown }).error === "string"
  ) {
    const msg = (parsed as { error: string }).error.trim();
    if (msg) return msg;
  }
  const trimmed = rawText.trim();
  return trimmed || fallback;
}

function mapStatusToError(
  status: number,
  parsed: unknown,
  rawText: string
): IsenApiError {
  switch (status) {
    case 401:
      return new IsenApiError(
        401,
        "UNAUTHORIZED",
        extractErrorMessage(parsed, rawText, "Identifiants WebAurion invalides")
      );
    case 400:
      return new IsenApiError(
        400,
        "BAD_REQUEST",
        extractErrorMessage(parsed, rawText, "Requête invalide")
      );
    case 500: {
      const trimmed = rawText.trim();
      const extracted = extractErrorMessage(parsed, rawText, "");
      const isAuthFailure =
        !trimmed ||
        /session|expir|token|unauthori|authentif/i.test(extracted);
      if (isAuthFailure) {
        return new IsenApiError(
          500,
          "SESSION_EXPIRED",
          extracted || "Session expirée ou invalide"
        );
      }
      return new IsenApiError(
        500,
        "TIMEOUT",
        extracted || "Erreur temporaire du serveur WebAurion"
      );
    }
    case 502:
    case 503:
    case 504:
      return new IsenApiError(
        status,
        "TIMEOUT",
        extractErrorMessage(
          parsed,
          rawText,
          "Le serveur WebAurion met trop de temps à répondre"
        )
      );
    default: {
      const code: IsenApiErrorCode =
        status >= 500 ? "TIMEOUT" : "BAD_REQUEST";
      return new IsenApiError(
        status,
        code,
        extractErrorMessage(parsed, rawText, `Erreur HTTP ${status}`)
      );
    }
  }
}

interface RequestOptions {
  method?: "GET" | "POST";
  token?: string;
  body?: unknown;
  timeoutMs?: number;
  expectText?: boolean;
  responseMode?: "json" | "text" | "photoDataUri";
  normalizeNullArray?: boolean;
  priority?: RequestPriority;
}

const inFlightRequests = new Map<string, Promise<unknown>>();
const tokenQueueTails = new Map<string, Promise<void>>();

export function resetRequestQueueForTests(): void {
  inFlightRequests.clear();
  tokenQueueTails.clear();
}

function enqueueForToken<T>(token: string, task: () => Promise<T>): Promise<T> {
  const previous = tokenQueueTails.get(token) ?? Promise.resolve();
  const run = previous.catch(() => undefined).then(task);
  const nextTail = run.then(
    () => undefined,
    () => undefined
  );
  tokenQueueTails.set(token, nextTail);
  nextTail.finally(() => {
    if (tokenQueueTails.get(token) === nextTail) {
      tokenQueueTails.delete(token);
    }
  });
  return run;
}

async function executeRequest<T>(
  path: string,
  options: RequestOptions
): Promise<T> {
  const {
    method = "GET",
    token,
    body,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    expectText = false,
    responseMode,
    normalizeNullArray = false,
    priority,
  } = options;

  const mode = responseMode ?? (expectText ? "text" : "json");
  const hasNativeTimeout =
    typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function";
  let fallbackTimeoutId: ReturnType<typeof setTimeout> | undefined;
  let signal: AbortSignal;
  if (hasNativeTimeout) {
    signal = AbortSignal.timeout(timeoutMs);
  } else {
    const controller = new AbortController();
    fallbackTimeoutId = setTimeout(() => controller.abort(), timeoutMs);
    signal = controller.signal;
  }

  const headers: Record<string, string> = {};
  if (token) {
    headers["Token"] = token;
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let res: Response;
  try {
    const fetchInit: RequestInit = {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    };
    if (priority !== undefined) {
      fetchInit.priority = priority;
    }
    res = await fetch(`${getIsenApiBaseUrl()}${path}`, fetchInit);
  } catch (err) {
    if (isTimeoutOrAbortError(err)) {
      throw new IsenApiError(
        504,
        "TIMEOUT",
        "Délai d'attente dépassé lors de la connexion à l'API ISEN",
        { cause: err }
      );
    }
    throw new IsenApiError(
      0,
      "NETWORK",
      err instanceof Error && err.message
        ? err.message
        : "Erreur réseau lors de la connexion à l'API ISEN",
      { cause: err }
    );
  } finally {
    if (fallbackTimeoutId !== undefined) {
      clearTimeout(fallbackTimeoutId);
    }
  }

  if (mode === "photoDataUri") {
    if (res.status === 404) {
      return null as unknown as T;
    }
    if (!res.ok) {
      const rawText = await res.text().catch(() => "");
      const parsed = safeParseJson(rawText);
      throw mapStatusToError(
        res.status,
        parsed.ok ? parsed.value : null,
        rawText
      );
    }
    const contentType =
      res.headers.get("content-type")?.split(";")[0]?.trim() || "image/jpeg";
    const buffer = await res.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes.length === 0) return null as unknown as T;

    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const base64 = btoa(binary);
    return `data:${contentType};base64,${base64}` as unknown as T;
  }

  const text = await res.text();
  const parsedResult = safeParseJson(text);
  const parsedValue = parsedResult.ok ? parsedResult.value : null;

  if (!res.ok) {
    throw mapStatusToError(res.status, parsedValue, text);
  }

  if (mode === "text") {
    const tokenValue =
      parsedResult.ok && typeof parsedResult.value === "string"
        ? parsedResult.value.trim()
        : text.trim();
    if (!tokenValue) {
      throw new IsenApiError(
        500,
        "SESSION_EXPIRED",
        "Jeton d'authentification vide reçu du serveur"
      );
    }
    return tokenValue as unknown as T;
  }

  if (!parsedResult.ok) {
    throw new IsenApiError(
      res.status,
      "BAD_REQUEST",
      "Réponse JSON invalide reçue du serveur"
    );
  }

  if (parsedResult.value === null && normalizeNullArray) {
    return [] as unknown as T;
  }

  return parsedResult.value as T;
}

async function request<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { method = "GET", token } = options;

  if (method !== "GET" || !token) {
    return executeRequest<T>(path, options);
  }

  const dedupeKey = `${token}::${path}`;
  const existing = inFlightRequests.get(dedupeKey);
  if (existing) {
    return existing as Promise<T>;
  }

  const promise = enqueueForToken(token, async () => {
    try {
      return await executeRequest<T>(path, options);
    } catch (err) {
      if (
        err instanceof IsenApiError &&
        err.status === 500 &&
        err.code !== "SESSION_EXPIRED"
      ) {
        if (process.env.NODE_ENV !== "test") {
          await new Promise((resolve) => setTimeout(resolve, 350));
        }
        return executeRequest<T>(path, options);
      }
      throw err;
    }
  }).finally(() => {
    if (inFlightRequests.get(dedupeKey) === promise) {
      inFlightRequests.delete(dedupeKey);
    }
  });

  inFlightRequests.set(dedupeKey, promise);
  return promise;
}

export function isEventDetailsEmpty(
  details: ScheduleEventDetails | null | undefined
): boolean {
  if (!details) return true;
  const rooms = Array.isArray(details.rooms) ? details.rooms : [];
  const teachers = Array.isArray(details.teachers) ? details.teachers : [];
  return (
    !details.courseName?.trim() &&
    !details.subject?.trim() &&
    !details.start?.trim() &&
    rooms.length === 0 &&
    teachers.length === 0
  );
}

export const isenApi = {
  login(username: string, password: string): Promise<string> {
    const payload: LoginRequest = { username, password };
    return request<string>("/token", {
      method: "POST",
      body: payload,
      expectText: true,
    });
  },

  async logout(token: string): Promise<void> {
    await request<{ valid?: boolean }>("/logout", {
      method: "POST",
      token,
      timeoutMs: 5_000,
    });
  },

  getAgenda(
    token: string,
    startMs: number | string,
    endMs: number | string,
    forceRefresh = false,
    priority?: RequestPriority
  ): Promise<ScheduleEvent[]> {
    const params = new URLSearchParams({
      start: String(startMs),
      end: String(endMs),
    });
    if (forceRefresh) {
      params.set("refresh", "true");
    }
    return request<ScheduleEvent[]>(`/agenda?${params.toString()}`, {
      token,
      normalizeNullArray: true,
      priority,
    });
  },

  getEventDetails(
    token: string,
    eventId: string,
    optionsOrForceRefresh:
      | boolean
      | {
          startMs?: number;
          endMs?: number;
          forceRefresh?: boolean;
          eventStart?: string;
          eventEnd?: string;
          title?: string;
        } = false
  ): Promise<ScheduleEventDetails> {
    const opts =
      typeof optionsOrForceRefresh === "boolean"
        ? { forceRefresh: optionsOrForceRefresh }
        : optionsOrForceRefresh;
    const params = new URLSearchParams();
    if (opts.startMs !== undefined) params.set("start", String(opts.startMs));
    if (opts.endMs !== undefined) params.set("end", String(opts.endMs));
    if (opts.forceRefresh) params.set("refresh", "true");
    if (opts.eventStart) params.set("eventStart", opts.eventStart);
    if (opts.eventEnd) params.set("eventEnd", opts.eventEnd);
    if (opts.title) params.set("title", opts.title);
    const qs = params.toString();
    const suffix = qs ? `?${qs}` : "";
    return request<ScheduleEventDetails>(
      `/agenda/event/${encodeURIComponent(eventId)}${suffix}`,
      { token }
    );
  },

  getNotations(
    token: string,
    forceRefresh = false,
    priority?: RequestPriority
  ): Promise<Notation[]> {
    const suffix = forceRefresh ? "?refresh=true" : "";
    return request<Notation[]>(`/notations${suffix}`, {
      token,
      normalizeNullArray: true,
      priority,
    });
  },

  getClassNotations(
    token: string,
    forceRefresh = false,
    priority?: RequestPriority
  ): Promise<ClassNotation[]> {
    const suffix = forceRefresh ? "?refresh=true" : "";
    return request<ClassNotation[]>(`/notations/class${suffix}`, {
      token,
      normalizeNullArray: true,
      priority,
    });
  },

  getAbsences(
    token: string,
    forceRefresh = false,
    priority?: RequestPriority
  ): Promise<Absence[]> {
    const suffix = forceRefresh ? "?refresh=true" : "";
    return request<Absence[]>(`/absences${suffix}`, {
      token,
      normalizeNullArray: true,
      priority,
    });
  },

  getPersonalInformations(
    token: string,
    forceRefresh = false,
    priority?: RequestPriority
  ): Promise<PersonalInformations> {
    const suffix = forceRefresh ? "?refresh=true" : "";
    return request<PersonalInformations>(`/personal-informations${suffix}`, {
      token,
      priority,
    });
  },

  /**
   * Fetches the student's binary profile photo from GET /v1/personal-informations/photo
   * and returns it as a base64 data URI (ready for <img src> and localStorage SWR cache).
   * Returns null when WebAurion has no photo (HTTP 404).
   */
  getPersonalPhoto(
    token: string,
    forceRefresh = false
  ): Promise<string | null> {
    const suffix = forceRefresh ? "?refresh=true" : "";
    return request<string | null>(`/personal-informations/photo${suffix}`, {
      token,
      responseMode: "photoDataUri",
    });
  },
};
