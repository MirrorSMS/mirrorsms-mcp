export declare const DEFAULT_BASE_URL: string;
export declare const API_KEYS_URL: string;
export declare const VERSION: string;

/** One SMS as returned by the MirrorSMS API. */
export interface Message {
  message_id: number;
  sender: string;
  /** Verification code extracted from the body, or null if none was found. */
  code: string | null;
  body: string;
  /** ISO 8601 time the phone received the SMS. */
  received_at: string;
  /** ISO 8601 time the SMS reached MirrorSMS. */
  arrived_at: string;
  /** Name of the phone that forwarded it. */
  device: string | null;
  sim: string | null;
}

export interface Device {
  id: number;
  name: string;
  platform: string;
  created_at: string | null;
  last_seen_at: string | null;
  message_count: number;
}

export interface QuotaInfo {
  /** Present when some messages are hidden because the plan's monthly limit is used up. */
  quota_exceeded?: boolean;
  quota_notice?: string;
}

export interface LatestCodeResult extends QuotaInfo {
  found: boolean;
  message: Message | null;
  latest_message_id: number | null;
}

export interface ListResult extends QuotaInfo {
  messages: Message[];
  latest_message_id: number | null;
}

export interface WaitResult extends QuotaInfo {
  found: boolean;
  /** True when a message arrived but is hidden by the plan limit (message is then null). */
  locked?: boolean;
  message: Message | null;
  message_id?: number;
  latest_message_id: number | null;
}

export interface DevicesResult {
  devices: Device[];
}

export interface MirrorSMSOptions {
  /** Read-only API key (sfk_...). Defaults to process.env.MIRRORSMS_API_KEY. */
  apiKey?: string;
  /** Defaults to process.env.MIRRORSMS_BASE_URL or https://mirrorsms.com. */
  baseUrl?: string;
  /** Custom fetch implementation. Defaults to globalThis.fetch. */
  fetch?: typeof fetch;
  userAgent?: string;
}

interface Signal {
  signal?: AbortSignal;
}

export interface LatestCodeOptions extends Signal {
  /** 1-1440, server default 10. */
  withinMinutes?: number;
  sender?: string;
}

export interface ListOptions extends Signal {
  /** 1-100, server default 20. */
  limit?: number;
  afterId?: number;
  /** 1-129600. */
  withinMinutes?: number;
  sender?: string;
  contains?: string;
}

export interface WaitOptions extends Signal {
  /** Seconds, 1-50, server default 30. */
  timeout?: number;
  afterId?: number;
  sender?: string;
  contains?: string;
  onlyWithCode?: boolean;
}

export interface WaitForCodeOptions extends Signal {
  sender?: string;
  contains?: string;
  /** Total seconds to wait, default 120. */
  timeout?: number;
  /** Only accept messages newer than this id. Defaults to the newest id at call time. */
  afterId?: number;
}

export declare class MirrorSMSError extends Error {
  name: 'MirrorSMSError';
  /** HTTP status, or 0 for network errors. */
  status: number;
  /** e.g. "unauthorized", "rate_limited", "daily_limit_reached", "bad_request", "network_error", "missing_api_key", "quota_exceeded". */
  code: string;
  /** Seconds from the Retry-After header, when present. */
  retryAfter: number | null;
}

export declare class MirrorSMS {
  constructor(options?: MirrorSMSOptions);
  readonly apiKey: string;
  readonly baseUrl: string;
  latestCode(options?: LatestCodeOptions): Promise<LatestCodeResult>;
  list(options?: ListOptions): Promise<ListResult>;
  wait(options?: WaitOptions): Promise<WaitResult>;
  devices(options?: Signal): Promise<DevicesResult>;
  /** Waits for a new message with a code; resolves to null on timeout. */
  waitForCode(options?: WaitForCodeOptions): Promise<Message | null>;
}

export default MirrorSMS;
