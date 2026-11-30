import type {
	IAuthenticateGeneric,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class PdfmuleApi implements ICredentialType {
	name = 'pdfmuleApi';

	displayName = 'PDFmule API';

	documentationUrl = 'https://pdfmule.com/docs';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description: 'Your PDFmule API key. You can get a free API key by signing up at <a href="https://pdfmule.com" target="_blank">pdfmule.com</a>.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}', //X-API-Key: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};
}
