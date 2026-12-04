import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { flattenLookup, mirrorSmsApiRequest } from './GenericFunctions';

/** The server never holds a long poll open for longer than this. */
const MAX_WAIT_SECONDS = 50;

export class MirrorSms implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'MirrorSMS',
		name: 'mirrorSms',
		icon: { light: 'file:../../icons/mirrorsms.svg', dark: 'file:../../icons/mirrorsms.dark.svg' },
		group: ['input'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Read SMS messages and verification codes from your phone with MirrorSMS',
		defaults: {
			name: 'MirrorSMS',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'mirrorSmsApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Message', value: 'message' },
					{ name: 'Device', value: 'device' },
				],
				default: 'message',
			},

			// ------------------------------------------------------------------ Message
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['message'] } },
				options: [
					{
						name: 'Get Latest Code',
						value: 'getLatestCode',
						description: 'Get the most recent message that contains a verification code',
						action: 'Get the latest verification code',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'Get recent messages, newest first',
						action: 'Get many messages',
					},
					{
						name: 'Wait for Message',
						value: 'wait',
						description: 'Wait until a new matching message arrives (up to 50 seconds)',
						action: 'Wait for a new message',
					},
				],
				default: 'getLatestCode',
			},

			// Get Latest Code
			{
				displayName: 'Within Minutes',
				name: 'withinMinutes',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 1440 },
				default: 10,
				displayOptions: { show: { resource: ['message'], operation: ['getLatestCode'] } },
				description: 'Only look at messages that arrived in the last this many minutes (1-1440)',
			},
			{
				displayName: 'Sender',
				name: 'sender',
				type: 'string',
				default: '',
				displayOptions: { show: { resource: ['message'], operation: ['getLatestCode'] } },
				placeholder: 'e.g. Google',
				description:
					'Only messages whose sender contains this text (case-insensitive). Leave empty for any sender.',
			},

			// Get Many
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 100 },
				default: 50,
				displayOptions: { show: { resource: ['message'], operation: ['getAll'] } },
				description: 'Max number of results to return',
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: { show: { resource: ['message'], operation: ['getAll'] } },
				options: [
					{
						displayName: 'After Message ID',
						name: 'afterId',
						type: 'number',
						typeOptions: { minValue: 0 },
						default: 0,
						description:
							'Only messages newer than this message ID. Use the latest_message_id from an earlier call.',
					},
					{
						displayName: 'Body Contains',
						name: 'contains',
						type: 'string',
						default: '',
						description: 'Only messages whose text contains this (case-insensitive)',
					},
					{
						displayName: 'Sender',
						name: 'sender',
						type: 'string',
						default: '',
						description: 'Only messages whose sender contains this text (case-insensitive)',
					},
					{
						displayName: 'Within Minutes',
						name: 'withinMinutes',
						type: 'number',
						typeOptions: { minValue: 1 },
						default: 60,
						description: 'Only messages that arrived in the last this many minutes',
					},
				],
			},

			// Wait for Message
			{
				displayName: 'Timeout (Seconds)',
				name: 'timeout',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: MAX_WAIT_SECONDS },
				default: 30,
				displayOptions: { show: { resource: ['message'], operation: ['wait'] } },
				description:
					'How long to wait for a new message before giving up (1-50). The output has found = false on timeout.',
			},
			{
				displayName: 'Filters',
				name: 'waitFilters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: { show: { resource: ['message'], operation: ['wait'] } },
				options: [
					{
						displayName: 'After Message ID',
						name: 'afterId',
						type: 'number',
						typeOptions: { minValue: 0 },
						default: 0,
						description:
							'Only messages newer than this message ID. If not set, messages that arrived up to 60 seconds before the node started also count.',
					},
					{
						displayName: 'Body Contains',
						name: 'contains',
						type: 'string',
						default: '',
						description: 'Only messages whose text contains this (case-insensitive)',
					},
					{
						displayName: 'Only With Code',
						name: 'onlyWithCode',
						type: 'boolean',
						default: false,
						description: 'Whether to only match messages that contain a verification code',
					},
					{
						displayName: 'Sender',
						name: 'sender',
						type: 'string',
						default: '',
						description: 'Only messages whose sender contains this text (case-insensitive)',
					},
				],
			},

			// ------------------------------------------------------------------ Device
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['device'] } },
				options: [
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List the phones connected to your MirrorSMS account',
						action: 'Get many devices',
					},
				],
				default: 'getAll',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				let results: IDataObject[];

				if (resource === 'message' && operation === 'getLatestCode') {
					const response = await mirrorSmsApiRequest.call(this, '/messages/latest-code', {
						within_minutes: this.getNodeParameter('withinMinutes', i, 10) as number,
						sender: (this.getNodeParameter('sender', i, '') as string).trim(),
					});
					results = [flattenLookup(response)];
				} else if (resource === 'message' && operation === 'getAll') {
					const filters = this.getNodeParameter('filters', i, {}) as IDataObject;
					const response = await mirrorSmsApiRequest.call(this, '/messages', {
						limit: this.getNodeParameter('limit', i, 50) as number,
						after_id: filters.afterId || undefined,
						within_minutes: filters.withinMinutes,
						sender: ((filters.sender as string) ?? '').trim(),
						contains: ((filters.contains as string) ?? '').trim(),
					});
					results = (response.messages as IDataObject[]) ?? [];
				} else if (resource === 'message' && operation === 'wait') {
					const timeout = Math.min(
						Math.max(Math.round(this.getNodeParameter('timeout', i, 30) as number), 1),
						MAX_WAIT_SECONDS,
					);
					const filters = this.getNodeParameter('waitFilters', i, {}) as IDataObject;
					const response = await mirrorSmsApiRequest.call(
						this,
						'/messages/wait',
						{
							timeout,
							after_id: filters.afterId || undefined,
							sender: ((filters.sender as string) ?? '').trim(),
							contains: ((filters.contains as string) ?? '').trim(),
							only_with_code: filters.onlyWithCode ? 'true' : undefined,
						},
						(timeout + 20) * 1000,
					);
					results = [flattenLookup(response)];
				} else if (resource === 'device' && operation === 'getAll') {
					const response = await mirrorSmsApiRequest.call(this, '/devices');
					results = (response.devices as IDataObject[]) ?? [];
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`The operation "${operation}" is not supported for resource "${resource}"`,
						{ itemIndex: i },
					);
				}

				returnData.push(
					...this.helpers.constructExecutionMetaData(this.helpers.returnJsonArray(results), {
						itemData: { item: i },
					}),
				);
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeApiError) {
					// Already wrapped by the request helper; this hands back the same error.
					error.context.itemIndex = i;
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: i });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
