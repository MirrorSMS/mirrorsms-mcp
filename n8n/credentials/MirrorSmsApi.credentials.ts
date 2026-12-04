import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class MirrorSmsApi implements ICredentialType {
	name = 'mirrorSmsApi';

	displayName = 'MirrorSMS API';

	icon: Icon = { light: 'file:../icons/mirrorsms.svg', dark: 'file:../icons/mirrorsms.dark.svg' };

	documentationUrl = 'https://github.com/MirrorSMS/mirrorsms-mcp/tree/main/n8n#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'sfk_...',
			description:
				'Read-only API key. Create one in the MirrorSMS console at https://mirrorsms.com/app#/api.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			required: true,
			default: 'https://mirrorsms.com',
			description: 'Only change this if you were told to use a different MirrorSMS server',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/api/v1/devices',
			method: 'GET',
		},
	};
}
