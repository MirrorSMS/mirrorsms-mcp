// Minimal MirrorSMS REST client. No dependencies: uses the global fetch of Node >= 18.

export const DEFAULT_BASE_URL = 'https://mirrorsms.com';
export const API_KEYS_URL = 'https://mirrorsms.com/app#/api';
export const VERSION = '1.0.0';

/** Error thrown for any non-2xx answer from the API (or a network failure). */
export class MirrorSMSError extends Error {
  constructor(message, { status = 0, code = 'error', retryAfter = null, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'MirrorSMSError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

const env = name => (typeof process !== 'undefined' && process.env ? process.env[name] : undefined);

export class MirrorSMS {
  /**
   * @param {{ apiKey?: string, baseUrl?: string, fetch?: typeof fetch, userAgent?: string }} [options]
   */
  constructor(options = {}) {
    this.apiKey = options.apiKey ?? env('MIRRORSMS_API_KEY') ?? '';
    this.baseUrl = String(options.baseUrl ?? env('MIRRORSMS_BASE_URL') ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
    this._fetch = options.fetch ?? globalThis.fetch;
    this.userAgent = options.userAgent ?? `mirrorsms-js/${VERSION}`;
    if (!this._fetch) throw new Error('No fetch implementation found. Use Node.js 18 or newer, or pass options.fetch.');
  }

  async _get(path, params = {}, { signal } = {}) {
    if (!this.apiKey) {
      throw new MirrorSMSError(
        `No API key. Create a read-only key at ${API_KEYS_URL} and set MIRRORSMS_API_KEY (or pass apiKey).`,
        { status: 401, code: 'missing_api_key' },
      );
    }
    const url = new URL(this.baseUrl + path);
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '' && v !== false) url.searchParams.set(k, String(v));
    }
    let res;
    try {
      res = await this._fetch(url, {
        headers: { Authorization: `Bearer ${this.apiKey}`, Accept: 'application/json', 'User-Agent': this.userAgent },
        signal,
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      throw new MirrorSMSError(`Could not reach ${this.baseUrl}: ${err?.cause?.code || err?.message || err}`, { code: 'network_error', cause: err });
    }
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    if (!res.ok) {
      // The API answers {error: "code", message: "..."}; tolerate {error: {code, message}} too.
      const e = body?.error;
      const code = (typeof e === 'string' ? e : e?.code) || `http_${res.status}`;
      let message = (typeof e === 'object' && e?.message) || body?.message || text.slice(0, 200) || res.statusText;
      if (res.status === 401) message = `${message.replace(/[;.]?\s*create a new one at \/app#\/api\.?/i, '.')} Create a read-only API key at ${API_KEYS_URL}.`.replace(/\s+/g, ' ').trim();
      const ra = res.headers.get('retry-after');
      throw new MirrorSMSError(message, { status: res.status, code, retryAfter: ra ? Number(ra) : null });
    }
    if (body === null) throw new MirrorSMSError(`Unexpected non-JSON response from ${url.pathname}`, { status: res.status, code: 'bad_response' });
    return body;
  }

  /** Newest message with a verification code. GET /api/v1/messages/latest-code */
  latestCode({ withinMinutes, sender, signal } = {}) {
    return this._get('/api/v1/messages/latest-code', { within_minutes: withinMinutes, sender }, { signal });
  }

  /** Recent messages, newest first. GET /api/v1/messages */
  list({ limit, afterId, withinMinutes, sender, contains, signal } = {}) {
    return this._get('/api/v1/messages', { limit, after_id: afterId, within_minutes: withinMinutes, sender, contains }, { signal });
  }

  /** Long-poll for one new message (up to 50 s). GET /api/v1/messages/wait */
  wait({ timeout, afterId, sender, contains, onlyWithCode, signal } = {}) {
    return this._get(
      '/api/v1/messages/wait',
      { timeout, after_id: afterId, sender, contains, only_with_code: onlyWithCode ? 'true' : undefined },
      { signal },
    );
  }

  /** Phones linked to the account. GET /api/v1/devices */
  async devices({ signal } = {}) {
    return this._get('/api/v1/devices', {}, { signal });
  }

  /**
   * Wait for a verification code that arrives after this call, polling repeatedly
   * until `timeout` seconds pass. Resolves to the message, or null on timeout.
   * Throws MirrorSMSError with code "quota_exceeded" if the message is hidden by the plan limit.
   */
  async waitForCode({ sender, contains, timeout = 120, afterId, signal } = {}) {
    const deadline = Date.now() + timeout * 1000;
    let after = afterId;
    if (after === undefined || after === null) {
      after = (await this.list({ limit: 1, signal })).latest_message_id ?? 0;
    }
    for (;;) {
      const left = Math.ceil((deadline - Date.now()) / 1000);
      if (left <= 0) return null;
      const r = await this.wait({ timeout: Math.min(50, left), afterId: after, sender, contains, onlyWithCode: true, signal });
      if (r.found && r.locked) {
        throw new MirrorSMSError(r.quota_notice || 'A message arrived but is hidden by the plan limit.', { status: 200, code: 'quota_exceeded' });
      }
      if (r.found && r.message) return r.message;
    }
  }
}

export default MirrorSMS;
