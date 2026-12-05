import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { listSearch } from './listSearch';
import { hostFields, hostOperations } from './resources/host';

export class Fluentbooking implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentBooking',
		name: 'fluentbooking',
		icon: {
			light: 'file:../../icons/fluentbooking.svg',
			dark: 'file:../../icons/fluentbooking.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Manage calendars, event types, bookings and availability schedules, and find open times in FluentBooking',
		defaults: {
			name: 'FluentBooking',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'fluentbookingApi', required: true }],
		requestDefaults: {
			// The credential turns these relative paths into the site's REST URL.
			ignoreHttpStatusErrors: true,
			returnFullResponse: true,
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json',
			},
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Host', value: 'host' },
				],
				default: 'host',
			},
			hostOperations,
			...hostFields,
		],
	};

	methods = { listSearch };
}
