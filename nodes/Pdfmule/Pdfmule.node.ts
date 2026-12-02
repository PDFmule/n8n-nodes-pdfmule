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
		//subtitle: '={{$parameter["operation"] + " (" + $parameter["sourceType"] + ")"}}',
        subtitle: 'Convert HTML to PDF, PNG, or JPEG',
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
				noDataExpression: true,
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

		const outputConfig: Record<
			string,
			{ endpointUrl: string; fileName: string; mimeType: string }
		> = {
			convertPdf: {
				endpointUrl: 'https://api.pdfmule.com/v1/convert/pdf',
				fileName: 'output.pdf',
				mimeType: 'application/pdf',
			},
			convertPng: {
				endpointUrl: 'https://api.pdfmule.com/v1/convert/png',
				fileName: 'output.png',
				mimeType: 'image/png',
			},
			convertJpeg: {
				endpointUrl: 'https://api.pdfmule.com/v1/convert/jpeg',
				fileName: 'output.jpeg',
				mimeType: 'image/jpeg',
			},
		};

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const sourceType = this.getNodeParameter('sourceType', itemIndex) as string;

				const config = outputConfig[operation];
				if (!config) {
					throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, {
						itemIndex,
					});
				}

				const body: Record<string, unknown> = {
					responseType: 'binary',
				};

				if (sourceType === 'html') {
					const html = (this.getNodeParameter('html', itemIndex) as string).trim();
					if (!html) {
						throw new NodeOperationError(this.getNode(), 'HTML is required when Source Type is HTML / CSS', {
							itemIndex,
						});
					}
					body.html = html;
				} else if (sourceType === 'url') {
					const url = (this.getNodeParameter('url', itemIndex) as string).trim();
					if (!url) {
						throw new NodeOperationError(this.getNode(), 'URL is required when Source Type is Webpage URL', {
							itemIndex,
						});
					}
					body.url = url;
				} else {
					throw new NodeOperationError(this.getNode(), `Unsupported source type: ${sourceType}`, {
						itemIndex,
					});
				}

				const options: IHttpRequestOptions = {
					method: 'POST',
					url: config.endpointUrl,
					headers: {
						'Content-Type': 'application/json',
					},
					body: JSON.stringify(body),
					json: false,
					encoding: 'text',
				};

				const responseData = await this.helpers.httpRequestWithAuthentication.call(
					this,
					'pdfmuleApi',
					options,
				);

				let rawBase64 = Buffer.isBuffer(responseData)
					? responseData.toString('utf8')
					: String(responseData ?? '');

				rawBase64 = rawBase64.trim();

				// If the API returned a JSON object containing a base64 field, extract it
				if (rawBase64.startsWith('{')) {
					try {
						const parsed = JSON.parse(rawBase64) as Record<string, unknown>;
						const candidate = parsed.data ?? parsed.file ?? parsed.base64 ?? parsed.content;
						if (typeof candidate === 'string') {
							rawBase64 = candidate;
						}
					} catch {
						// Leave rawBase64 as-is if JSON parsing fails
					}
				}

				// Strip optional data URI prefix if present (e.g., data:application/pdf;base64,...)
				rawBase64 = rawBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');

				const decodedBuffer = Buffer.from(rawBase64, 'base64');

				const binaryData = await this.helpers.prepareBinaryData(
					decodedBuffer,
					config.fileName,
					config.mimeType,
				);

				returnData.push({
					json: {
						success: true,
						operation,
						sourceType,
					},
					binary: {
						data: binaryData,
					},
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