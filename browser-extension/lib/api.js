// MirrorSMS REST API client shared by the background worker, popup and options page.
// Only talks to the configured server (default https://mirrorsms.com) and only sends the API key.

export const DEFAULT_BASE_URL = "https://mirrorsms.com";
export const API_KEYS_URL = "https://mirrorsms.com/app#/api";
export const PRIVACY_URL = "https://mirrorsms.com/privacy";

export const DEFAULT_SETTINGS = {
  apiKey: "",
  baseUrl: DEFAULT_BASE_URL,
  autoWait: false,
};

export async function getSettings() {
  const s = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...s, baseUrl: normalizeBaseUrl(s.baseUrl) || DEFAULT_BASE_URL };
}

export function normalizeBaseUrl(url) {
  try {
    const u = new URL(String(url || "").trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.origin;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(kind, message, { status = 0, retryAfter = 0 } = {}) {
    super(message || kind);
    this.kind = kind; // "no_key" | "unauthorized" | "quota" | "rate_limited" | "network" | "bad_request" | "server"
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

/** GET {baseUrl}{path}?{params} with the stored API key. */
export async function apiGet(path, params = {}, { settings, signal } = {}) {
  const s = settings || (await getSettings());
  if (!s.apiKey) throw new ApiError("no_key", "API key not set");
  const url = new URL(path, s.baseUrl);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  let res;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${s.apiKey}`, Accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
      signal,
    });
  } catch (e) {
    if (e && e.name === "AbortError") throw e;
    throw new ApiError("network", String((e && e.message) || e));
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON body */
  }
  if (res.ok) return body || {};
  // Error bodies look like {"error":"unauthorized","message":"..."} (or {"error":{code,message}}).
  const err = body && body.error;
  const code = typeof err === "string" ? err : err && err.code;
  const message = (body && body.message) || (err && err.message) || `HTTP ${res.status}`;
  const retryAfter = Number(res.headers.get("Retry-After")) || 0;
  if (res.status === 401 || res.status === 403) throw new ApiError("unauthorized", message, { status: res.status });
  if (res.status === 429) {
    const kind = /quota|daily|limit_reached|exceeded/i.test(`${code} ${message}`) ? "quota" : "rate_limited";
    throw new ApiError(kind, message, { status: 429, retryAfter });
  }
  if (res.status === 400) throw new ApiError("bad_request", message, { status: 400 });
  throw new ApiError("server", message, { status: res.status });
}

export const listMessages = (limit = 5, opts) => apiGet("/api/v1/messages", { limit }, opts);
export const latestCode = (withinMinutes = 10, opts) =>
  apiGet("/api/v1/messages/latest-code", { within_minutes: withinMinutes }, opts);
export const waitForCode = (afterId, timeout = 50, opts = {}) =>
  apiGet(
    "/api/v1/messages/wait",
    { timeout, after_id: afterId, only_with_code: opts.onlyWithCode === false ? "false" : "true" },
    opts
  );
export const listDevices = (opts) => apiGet("/api/v1/devices", {}, opts);

/** Localized, user-facing message for an error thrown by apiGet. */
export function errorText(e) {
  const t = (k, ...a) => chrome.i18n.getMessage(k, a) || k;
  if (!(e instanceof ApiError)) return t("errGeneric", String((e && e.message) || e));
  switch (e.kind) {
    case "no_key":
      return t("errKeyMissing");
    case "unauthorized":
      return t("errInvalidKey");
    case "quota":
      return t("errQuota");
    case "rate_limited":
      return t("errRateLimited");
    case "network":
      return t("errNetwork");
    default:
      return t("errGeneric", e.message);
  }
}
