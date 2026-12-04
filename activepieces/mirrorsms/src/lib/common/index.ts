import {
  AuthenticationType,
  httpClient,
  HttpError,
  HttpMethod,
  QueryParams,
} from '@activepieces/pieces-common';

async function get<T>({
  apiKey,
  path,
  query,
}: {
  apiKey: string;
  path: string;
  query?: Record<string, string | number | boolean | null | undefined>;
}): Promise<T> {
  try {
    const response = await httpClient.sendRequest<T>({
      method: HttpMethod.GET,
      url: `${MIRRORSMS_BASE_URL}/api/v1${path}`,
      authentication: {
        type: AuthenticationType.BEARER_TOKEN,
        token: apiKey,
      },
      queryParams: toQueryParams(query ?? {}),
    });
    return response.body;
  } catch (error) {
    throw new Error(describeApiError(error));
  }
}

async function listDevices({ apiKey }: { apiKey: string }): Promise<MirrorSmsDevice[]> {
  const body = await get<{ devices: MirrorSmsDevice[] }>({ apiKey, path: '/devices' });
  return body.devices ?? [];
}

async function listMessages({
  apiKey,
  limit,
  afterId,
  withinMinutes,
  sender,
  contains,
}: {
  apiKey: string;
  limit?: number;
  afterId?: number;
  withinMinutes?: number;
  sender?: string;
  contains?: string;
}): Promise<MirrorSmsListResponse> {
  return get<MirrorSmsListResponse>({
    apiKey,
    path: '/messages',
    query: {
      limit,
      after_id: afterId,
      within_minutes: withinMinutes,
      sender,
      contains,
    },
  });
}

async function getLatestCode({
  apiKey,
  withinMinutes,
  sender,
}: {
  apiKey: string;
  withinMinutes?: number;
  sender?: string;
}): Promise<MirrorSmsSingleResponse> {
  return get<MirrorSmsSingleResponse>({
    apiKey,
    path: '/messages/latest-code',
    query: { within_minutes: withinMinutes, sender },
  });
}

async function waitForMessage({
  apiKey,
  timeoutSeconds,
  afterId,
  sender,
  contains,
  onlyWithCode,
}: {
  apiKey: string;
  timeoutSeconds: number;
  afterId?: number;
  sender?: string;
  contains?: string;
  onlyWithCode: boolean;
}): Promise<MirrorSmsSingleResponse> {
  return get<MirrorSmsSingleResponse>({
    apiKey,
    path: '/messages/wait',
    query: {
      timeout: timeoutSeconds,
      after_id: afterId,
      sender,
      contains,
      only_with_code: onlyWithCode ? 'true' : undefined,
    },
  });
}

function flattenResult(result: MirrorSmsSingleResponse): FlatMessageResult {
  const message = result.message;
  return {
    found: result.found === true && message !== null && message !== undefined,
    locked: result.locked === true,
    message_id: message?.message_id ?? null,
    sender: message?.sender ?? null,
    code: message?.code ?? null,
    body: message?.body ?? null,
    received_at: message?.received_at ?? null,
    arrived_at: message?.arrived_at ?? null,
    device: message?.device ?? null,
    sim: message?.sim ?? null,
    latest_message_id: result.latest_message_id ?? null,
    notice: result.quota_notice ?? null,
  };
}

function requireIntegerInRange({
  value,
  min,
  max,
  fieldName,
}: {
  value: number | undefined | null;
  min: number;
  max: number;
  fieldName: string;
}): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${fieldName} must be a whole number between ${min} and ${max}.`);
  }
  return value;
}

function emptyToUndefined(value: string | undefined | null): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function toQueryParams(
  query: Record<string, string | number | boolean | null | undefined>
): QueryParams {
  return Object.fromEntries(
    Object.entries(query)
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .map(([key, value]) => [key, String(value)])
  );
}

function describeApiError(error: unknown): string {
  if (!(error instanceof HttpError)) {
    return error instanceof Error ? error.message : String(error);
  }
  const { status, body } = error.response;
  const serverMessage = extractServerMessage(body);
  if (status === 401) {
    return `MirrorSMS rejected the API key (401). ${serverMessage ?? 'Create a new key at https://mirrorsms.com/app#/api and reconnect.'}`;
  }
  if (status === 429) {
    return `MirrorSMS rate limit or daily quota reached (429). ${serverMessage ?? 'Try again later.'}`;
  }
  return `MirrorSMS API error (${status}). ${serverMessage ?? JSON.stringify(body)}`;
}

function extractServerMessage(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null) {
    return typeof body === 'string' && body.length > 0 ? body : undefined;
  }
  const message = Reflect.get(body, 'message');
  if (typeof message === 'string') {
    return message;
  }
  const nested = Reflect.get(body, 'error');
  if (typeof nested === 'object' && nested !== null) {
    const nestedMessage = Reflect.get(nested, 'message');
    return typeof nestedMessage === 'string' ? nestedMessage : undefined;
  }
  return undefined;
}

export const MIRRORSMS_BASE_URL = 'https://mirrorsms.com';

export const mirrorSmsApi = {
  listDevices,
  listMessages,
  getLatestCode,
  waitForMessage,
};

export const mirrorSmsUtils = {
  flattenResult,
  requireIntegerInRange,
  emptyToUndefined,
};

export const sampleMessage: MirrorSmsMessage = {
  message_id: 1042,
  sender: '+15550100',
  code: '482913',
  body: 'Your Acme verification code is 482913',
  received_at: '2026-01-15T09:30:12.000Z',
  arrived_at: '2026-01-15T09:30:13.000Z',
  device: 'My iPhone',
  sim: null,
};

export type MirrorSmsMessage = {
  message_id: number;
  sender: string | null;
  code: string | null;
  body: string | null;
  received_at: string | null;
  arrived_at: string | null;
  device: string | null;
  sim: string | null;
};

export type MirrorSmsDevice = {
  id: number;
  name: string;
  platform: string;
  created_at: string;
  last_seen_at: string | null;
  message_count: number;
};

export type MirrorSmsListResponse = {
  messages: MirrorSmsMessage[];
  latest_message_id: number | null;
  quota_exceeded?: boolean;
  quota_notice?: string;
};

export type MirrorSmsSingleResponse = {
  found: boolean;
  locked?: boolean;
  message: MirrorSmsMessage | null;
  latest_message_id?: number | null;
  quota_notice?: string;
};

export type FlatMessageResult = {
  found: boolean;
  locked: boolean;
  message_id: number | null;
  sender: string | null;
  code: string | null;
  body: string | null;
  received_at: string | null;
  arrived_at: string | null;
  device: string | null;
  sim: string | null;
  latest_message_id: number | null;
  notice: string | null;
};
