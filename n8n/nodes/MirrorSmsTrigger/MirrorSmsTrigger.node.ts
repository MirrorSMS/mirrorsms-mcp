import type {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import type { MirrorSmsMessage } from '../MirrorSms/GenericFunctions';
import { mirrorSmsApiRequest } from '../MirrorSms/GenericFunctions';

interface TriggerState extends IDataObject {
	lastMessageId?: number;
}

export class MirrorSmsTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'MirrorSMS Trigger',
		name: 'mirrorSmsTrigger',
		icon: { light: 'file:../../icons/mirrorsms.svg', dark: 'file:../../icons/mirrorsms.dark.svg' },
		group: ['trigger'],
		version: 1,
		description: 'Starts the workflow when a new SMS arrives on your phone',
		subtitle: '={{"New SMS"}}',
		defaults: {
			name: 'MirrorSMS Trigger',
		},
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'mirrorSmsApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Only With Code',
				name: 'onlyWithCode',
				type: 'boolean',
				default: false,
				description: 'Whether to only trigger on messages that contain a verification code',
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				options: [
					{
						displayName: 'Body Contains',
						name: 'contains',
						type: 'string',
						default: '',
						description: 'Only trigger on messages whose text contains this (case-insensitive)',
					},
					{
						displayName: 'Sender',
						name: 'sender',
						type: 'string',
						default: '',
						description:
							'Only trigger on messages whose sender contains this text (case-insensitive)',
					},
				],
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const state = this.getWorkflowStaticData('node') as TriggerState;
		const onlyWithCode = this.getNodeParameter('onlyWithCode', false) as boolean;
		const filters = this.getNodeParameter('filters', {}) as IDataObject;
		const query: IDataObject = {
			sender: ((filters.sender as string) ?? '').trim(),
			contains: ((filters.contains as string) ?? '').trim(),
		};
		const matches = (message: MirrorSmsMessage) => !onlyWithCode || Boolean(message.code);

		// Manual test: show the most recent matching message so the user can map its fields.
		if (this.getMode() === 'manual') {
			const response = await mirrorSmsApiRequest.call(this, '/messages', { ...query, limit: 100 });
			const latest = ((response.messages as MirrorSmsMessage[]) ?? []).find(matches);
			if (!latest) return null;
			return [this.helpers.returnJsonArray([latest])];
		}

		// First activation: remember where we are and wait for new messages.
		if (state.lastMessageId === undefined) {
			const response = await mirrorSmsApiRequest.call(this, '/messages', { limit: 1 });
			state.lastMessageId = Number(response.latest_message_id ?? 0);
			return null;
		}

		const response = await mirrorSmsApiRequest.call(this, '/messages', {
			...query,
			after_id: state.lastMessageId,
			limit: 100,
		});
		const messages = (response.messages as MirrorSmsMessage[]) ?? [];

		// The API lists newest first. Move the cursor to the newest message we saw, or to the
		// account's latest ID when nothing matched the filters.
		const newestSeen = messages.reduce((max, m) => Math.max(max, Number(m.message_id)), 0);
		const latestId = Number(response.latest_message_id ?? 0);
		state.lastMessageId = Math.max(state.lastMessageId, messages.length ? newestSeen : latestId);

		const fresh = messages.filter(matches).reverse(); // oldest first
		if (!fresh.length) return null;
		return [this.helpers.returnJsonArray(fresh)];
	}
}
