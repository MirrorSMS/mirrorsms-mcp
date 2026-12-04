// Plain HTTP client for the MirrorSMS REST API. No Raycast imports, so it can be
// exercised from Node directly.

export interface Message {
  message_id: number;
  sender: string;
  code: string | null;
  body: string;
  received_at: string;
  arrived_at: string;
  device: string | null;
  sim: string | null;
}

export interface MessagesResponse {
  messages: Message[];
  latest_message_id: number | null;
  quota_exceeded?: boolean;
  quota_notice?: string;
}

export interface SingleMessageResponse {
  found: boolean;
  message: Message | null;
  latest_message_id: number | null;
  locked?: boolean;
  quota_notice?: string;
}

export interface Device {
  id: number;
  name: string;
  platform: string;
  created_at: string;
  last_seen_at: string | null;
  message_count: number;
}

export interface DevicesResponse {
  devices: Device[];
}

export class MirrorSMSError extends Error {
  status: number;
  retryAfter?: number;

  constructor(message: string, status: number, retryAfter?: number) {
    super(message);
    this.name = "MirrorSMSError";
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export interface ClientConfig {
  apiKey: string;
  baseUrl?: string;
}

type Query = Record<string, string | number | boolean | undefined | null>;

export function normalizeBaseUrl(baseUrl?: string): string {
  const trimmed = (baseUrl ?? "").trim().replace(/\/+$/, "");
  return trimmed || "https://mirrorsms.com";
}

export function buildUrl(baseUrl: string | undefined, path: string, query: Query = {}): string {
  const url = new URL(normalizeBaseUrl(baseUrl) + path);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  return url.toString();
}

export function authHeaders(apiKey: string): Record<string, string> {
  return { Authorization: `Bearer ${apiKey.trim()}`, Accept: "application/json" };
}

/** Turns a non-2xx response into a readable error. */
export async function toError(response: Response): Promise<MirrorSMSError> {
  let detail = "";
  try {
    const data = (await response.json()) as { error?: string | { code?: string; message?: string }; message?: string };
    if (typeof data.error === "object" && data.error) detail = data.error.message ?? data.error.code ?? "";
    else detail = data.message ?? data.error ?? "";
  } catch {
    // Body was not JSON.
  }
  const retryHeader = response.headers.get("retry-after");
  const retryAfter = retryHeader ? Number(retryHeader) : undefined;
  if (response.status === 401) {
    return new MirrorSMSError(detail || "Invalid API key. Create a new one at mirrorsms.com/app#/api.", 401);
  }
  if (response.status === 429) {
    const wait = retryAfter && Number.isFinite(retryAfter) ? ` Try again in ${retryAfter}s.` : "";
    return new MirrorSMSError((detail || "Rate limit reached.") + wait, 429, retryAfter);
  }
  return new MirrorSMSError(detail || `Request failed with status ${response.status}`, response.status);
}

export class MirrorSMSClient {
  private apiKey: string;
  private baseUrl: string;

  constructor(config: ClientConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = normalizeBaseUrl(config.baseUrl);
  }

  private async get<T>(path: string, query: Query = {}, signal?: AbortSignal): Promise<T> {
    const response = await fetch(buildUrl(this.baseUrl, path, query), {
      headers: authHeaders(this.apiKey),
      signal,
    });
    if (!response.ok) throw await toError(response);
    return (await response.json()) as T;
  }

  listMessages(
    params: { limit?: number; afterId?: number; withinMinutes?: number; sender?: string; contains?: string } = {},
    signal?: AbortSignal,
  ): Promise<MessagesResponse> {
    return this.get<MessagesResponse>(
      "/api/v1/messages",
      {
        limit: params.limit,
        after_id: params.afterId,
        within_minutes: params.withinMinutes,
        sender: params.sender,
        contains: params.contains,
      },
      signal,
    );
  }

  latestCode(params: { withinMinutes?: number; sender?: string } = {}, signal?: AbortSignal) {
    return this.get<SingleMessageResponse>(
      "/api/v1/messages/latest-code",
      { within_minutes: params.withinMinutes, sender: params.sender },
      signal,
    );
  }

  waitOnce(
    params: {
      timeout?: number;
      afterId?: number | null;
      sender?: string;
      contains?: string;
      onlyWithCode?: boolean;
    } = {},
    signal?: AbortSignal,
  ) {
    return this.get<SingleMessageResponse>(
      "/api/v1/messages/wait",
      {
        timeout: params.timeout,
        after_id: params.afterId ?? undefined,
        sender: params.sender,
        contains: params.contains,
        only_with_code: params.onlyWithCode ? "true" : undefined,
      },
      signal,
    );
  }

  /**
   * Long-polls until a message with a code arrives or `totalSeconds` elapse.
   * Returns null on timeout. Without `afterId` the server also accepts a code
   * that arrived up to 60 seconds before the first request.
   */
  async waitForCode(
    totalSeconds: number,
    signal?: AbortSignal,
    options: { pollSeconds?: number; afterId?: number | null } = {},
  ): Promise<SingleMessageResponse | null> {
    const pollSeconds = options.pollSeconds ?? 30;
    const deadline = Date.now() + totalSeconds * 1000;
    let afterId: number | null = options.afterId ?? null;
    while (Date.now() < deadline) {
      if (signal?.aborted) return null;
      const remaining = Math.ceil((deadline - Date.now()) / 1000);
      const timeout = Math.max(1, Math.min(pollSeconds, 50, remaining));
      const result: SingleMessageResponse = await this.waitOnce({ timeout, afterId, onlyWithCode: true }, signal);
      if (result.found) return result;
      if (result.latest_message_id !== null && result.latest_message_id !== undefined) {
        afterId = result.latest_message_id;
      } else if (afterId === null) {
        afterId = 0;
      }
    }
    return null;
  }

  listDevices(signal?: AbortSignal) {
    return this.get<DevicesResponse>("/api/v1/devices", {}, signal);
  }
}
