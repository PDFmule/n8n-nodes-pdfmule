import type {
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

export class Pdfmule implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'PDFmule',
		name: 'pdfmule',
		icon: { light: 'file:pdfmule.svg', dark: 'file:pdfmule.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"] + " (" + $parameter["sourceType"] + ")"}}',
		description: 'Convert HTML/CSS or webpage URLs to PDF, PNG, or JPEG using PDFmule API',
		defaults: {
			name: 'PDFmule',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'pdfmuleApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Convert to PDF',
						value: 'convertPdf',
						action: 'Convert HTML or URL to PDF',
					},
					{
						name: 'Convert to PNG',
						value: 'convertPng',
						action: 'Convert HTML or URL to PNG',
					},
					{
						name: 'Convert to JPEG',
						value: 'convertJpeg',
						action: 'Convert HTML or URL to JPEG',
					},
				],
				default: 'convertPdf',
			},
			{
				displayName: 'Source Type',
				name: 'sourceType',
				type: 'options',
				options: [
					{ name: 'HTML / CSS', value: 'html' },
					{ name: 'Webpage URL', value: 'url' },
				],
				default: 'html',
				description: 'Choose either HTML/CSS or a webpage URL',
			},
			{
				displayName: 'HTML',
				name: 'html',
				type: 'string',
				typeOptions: {
					rows: 6,
				},
				default: '',
				required: true,
				displayOptions: {
					show: {
						sourceType: ['html'],
					},
				},
				description: 'Raw HTML/CSS markup to convert',
			},
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				default: '',
				required: true,
				displayOptions: {
					show: {
						sourceType: ['url'],
					},
				},
				placeholder: 'https://example.com',
				description: 'Webpage URL to convert',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const sourceType = this.getNodeParameter('sourceType', itemIndex) as string;

				const body: Record<string, unknown> = {};
				if (sourceType === 'html') {
					body.html = this.getNodeParameter('html', itemIndex) as string;
				} else if (sourceType === 'url') {
					body.url = this.getNodeParameter('url', itemIndex) as string;
				} else {
					throw new NodeOperationError(this.getNode(), `Unsupported source type: ${sourceType}`, {
						itemIndex,
					});
				}

				// Replace the URL/method/body below with the exact endpoint and fields from PDFmule's API docs
				const options: IHttpRequestOptions = {
					method: 'POST',
					url: 'https://api.pdfmule.com/v1/convert/pdf',
					body,
					json: true,
				};

				const responseData = await this.helpers.httpRequestWithAuthentication.call(
					this,
					'pdfmuleApi',
					options,
				);

				returnData.push({
					json: typeof responseData === 'object' && responseData !== null
						? (responseData as Record<string, any>)
						: { data: responseData },
					pairedItem: { item: itemIndex },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { ...items[itemIndex].json, error: (error as Error).message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		}

		return [returnData];
	}
}