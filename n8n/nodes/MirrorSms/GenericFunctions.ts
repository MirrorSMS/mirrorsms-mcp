import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IPollFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

type MirrorSmsContext = IExecuteFunctions | IPollFunctions | ILoadOptionsFunctions;

export interface MirrorSmsMessage extends IDataObject {
	message_id: number;
	sender: string;
	code: string | null;
	body: string;
	received_at: string | null;
	arrived_at: string | null;
	device: string | null;
	sim: string | null;
}

/** Drops empty values so that only filters the user actually set are sent. */
export function cleanQuery(query: IDataObject): IDataObject {
	const result: IDataObject = {};
	for (const [key, value] of Object.entries(query)) {
		if (value === undefined || value === null || value === '' || value === false) continue;
		result[key] = value;
	}
	return result;
}

/** Calls the MirrorSMS REST API with the MirrorSMS API credential. */
export async function mirrorSmsApiRequest(
	this: MirrorSmsContext,
	path: string,
	qs: IDataObject = {},
	timeoutMs?: number,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('mirrorSmsApi');
	const baseUrl = String(credentials.baseUrl || 'https://mirrorsms.com').replace(/\/+$/, '');

	const options: IHttpRequestOptions = {
		method: 'GET',
		url: `${baseUrl}/api/v1${path}`,
		qs: cleanQuery(qs),
		json: true,
		headers: { Accept: 'application/json' },
	};
	if (timeoutMs) options.timeout = timeoutMs;

	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			'mirrorSmsApi',
			options,
		)) as IDataObject;
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject, {
			message: describeError(error as JsonObject),
		});
	}
}

/** Builds a readable message from the API's `{ error, message }` body. */
function describeError(error: JsonObject): string {
	const response = (error.response ?? {}) as JsonObject;
	const status = (response.status ?? error.httpCode ?? error.status) as number | string | undefined;
	let body = (response.data ?? error.description) as JsonObject | string | undefined;
	if (typeof body === 'string') {
		try {
			body = JSON.parse(body) as JsonObject;
		} catch {
			// Keep the raw string
		}
	}
	const apiMessage =
		body && typeof body === 'object' && typeof body.message === 'string' ? body.message : undefined;

	if (String(status) === '401') {
		return `MirrorSMS rejected the API key. ${apiMessage ?? 'Create a new key at https://mirrorsms.com/app#/api.'}`;
	}
	if (String(status) === '429') {
		return `MirrorSMS rate limit reached. ${apiMessage ?? 'Try again later.'}`;
	}
	if (apiMessage) return `MirrorSMS request failed: ${apiMessage}`;
	return `MirrorSMS request failed: ${String(error.message ?? 'unknown error')}`;
}

/** Turns a `{ found, message, latest_message_id }` response into one flat item. */
export function flattenLookup(response: IDataObject): IDataObject {
	const { message, ...rest } = response;
	return {
		...rest,
		...((message as IDataObject | null) ?? {}),
	};
}
