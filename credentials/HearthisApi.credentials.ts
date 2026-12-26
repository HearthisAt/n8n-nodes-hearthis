import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class HearthisApi implements ICredentialType {
	name = 'hearthisApi';

	displayName = 'hearthis.at API';

	icon: Icon = { light: 'file:../icons/hearthis.svg', dark: 'file:../icons/hearthis.dark.svg' };

	documentationUrl = 'https://github.com/HearthisAt/n8n-nodes-hearthis#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			placeholder: 'e.g. htp_...',
			description:
				'Create it in the hearthis.at Studio under Channel, API keys. API keys need a Premium account. Give the key the right to write if workflows upload or change sounds.',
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
			baseURL: 'https://api-v2.hearthis.at',
			url: '/oauth/userinfo/',
			method: 'GET',
		},
	};
}
