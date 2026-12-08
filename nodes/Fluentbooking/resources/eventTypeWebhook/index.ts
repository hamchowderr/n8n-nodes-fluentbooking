import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import { calendarLocator, eventLocator } from '../../shared/descriptions';
import { getManyFields, operationRouting } from '../../shared/routing';

/**
 * An event type's outgoing webhook feeds (FluentBooking Pro): FluentBooking
 * calls the URL when a booking of the event type is confirmed, cancelled,
 * completed, rescheduled or rejected.
 */

const resource = 'eventTypeWebhook';
const show = (operation: string[]) => ({ resource: [resource], operation });

const base = '/calendars/{calendarId}/events/{eventId}/webhooks';

/** The triggers FluentBooking Pro 2.6.0 offers (WebhookController::eventTriggers). */
export const WEBHOOK_TRIGGER_OPTIONS = [
	{ name: 'Booking Canceled', value: 'booking_schedule_cancelled' },
	{ name: 'Booking Completed', value: 'booking_schedule_completed' },
	{ name: 'Booking Confirmed', value: 'after_booking_scheduled' },
	{ name: 'Booking Rejected', value: 'booking_schedule_rejected' },
	{ name: 'Booking Rescheduled', value: 'after_booking_rescheduled' },
];

interface KeyValueRows {
	pairs?: Array<{ key?: string; value?: string }>;
}

function rows(value: unknown): Array<{ key: string; value: string }> {
	return ((value as KeyValueRows | undefined)?.pairs ?? [])
		.filter((row) => row.key)
		.map((row) => ({ key: String(row.key), value: String(row.value ?? '') }));
}

/**
 * preSend: builds `{ webhook: { id, settings } }`, the shape the save route
 * reads. FluentBooking stores the settings as sent, so every field is sent.
 */
export async function webhookToBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const operation = this.getNodeParameter('operation') as string;
	const headers = rows(this.getNodeParameter('webhookHeaders', {}));
	const fields = rows(this.getNodeParameter('webhookFields', {}));
	const settings: IDataObject = {
		name: this.getNodeParameter('webhookName') as string,
		request_url: this.getNodeParameter('webhookUrl') as string,
		event_triggers: this.getNodeParameter('webhookTriggers') as string[],
		enabled: this.getNodeParameter('webhookEnabled', true) as boolean,
		request_method: this.getNodeParameter('webhookMethod', 'POST') as string,
		request_format: this.getNodeParameter('webhookFormat', 'JSON') as string,
		request_body: this.getNodeParameter('webhookBody', 'all_data') as string,
		fields: fields.length ? fields : [{ key: '', value: '' }],
		with_header: headers.length ? 'yup' : 'nop',
		request_headers: headers.length ? headers : [{ key: '', value: '' }],
	};
	const id = operation === 'update' ? Number(this.getNodeParameter('webhookId')) : 0;
	return { ...requestOptions, body: { webhook: { id, settings } } };
}

const keyValue = (displayName: string, name: string, description: string): INodeProperties => ({
	displayName,
	name,
	description,
	type: 'fixedCollection',
	typeOptions: { multipleValues: true },
	placeholder: `Add ${displayName.replace(/s$/, '')}`,
	default: {},
	options: [
		{
			displayName: 'Pair',
			name: 'pairs',
			values: [
				{ displayName: 'Key', name: 'key', type: 'string', default: '' },
				{
					displayName: 'Value',
					name: 'value',
					type: 'string',
					default: '',
					description: 'Text, or smart codes such as {{guest.email}}',
				},
			],
		},
	],
	displayOptions: { show: show(['create', 'update']) },
});

export const eventTypeWebhookOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [
		{
			name: 'Copy',
			value: 'copy',
			action: 'Copy event type webhooks',
			description:
				"Requires FluentBooking Pro. Add copies of another event type's webhooks to this event type.",
			routing: operationRouting({ method: 'POST', path: `${base}/clone`, pro: true }),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create event type webhook',
			description:
				'Requires FluentBooking Pro. Call a URL when bookings of an event type are confirmed, cancelled, completed, rescheduled or rejected.',
			routing: operationRouting({ method: 'POST', path: base, pro: true, preSend: [webhookToBody] }),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete event type webhook',
			description: 'Requires FluentBooking Pro. Permanently remove a webhook from an event type.',
			routing: operationRouting({
				method: 'DELETE',
				path: `${base}/{webhookId}`,
				pro: true,
				deleted: true,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many event type webhooks',
			description: "Requires FluentBooking Pro. List an event type's webhooks with their settings.",
			routing: operationRouting({ method: 'GET', path: base, pro: true, rootProperty: 'feeds' }),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update event type webhook',
			description: 'Requires FluentBooking Pro. Replace all settings of a webhook.',
			routing: operationRouting({ method: 'POST', path: base, pro: true, preSend: [webhookToBody] }),
		},
	],
	default: 'getAll',
};

export const eventTypeWebhookFields: INodeProperties[] = [
	{ ...calendarLocator, displayOptions: { show: show(['copy', 'create', 'delete', 'getAll', 'update']) } },
	{ ...eventLocator, displayOptions: { show: show(['copy', 'create', 'delete', 'getAll', 'update']) } },
	{
		displayName: 'Webhook ID',
		name: 'webhookId',
		description: "The webhook's ID, which 'Get Many' returns",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['delete', 'update']) },
	},
	{
		displayName: 'Copy From Event Type ID',
		name: 'fromEventId',
		description: 'The ID of the event type whose webhooks are copied. Webhooks with a URL FluentBooking no longer accepts are skipped.',
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['copy']) },
		routing: { send: { type: 'body', property: 'from_event_id' } },
	},
	{
		displayName: 'Name',
		name: 'webhookName',
		description: 'A name to recognise the webhook by',
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: show(['create', 'update']) },
	},
	{
		displayName: 'URL',
		name: 'webhookUrl',
		description: 'The public http or https URL FluentBooking calls. Internal addresses are refused.',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. https://example.com/hooks/booking',
		displayOptions: { show: show(['create', 'update']) },
	},
	{
		displayName: 'Trigger On',
		name: 'webhookTriggers',
		type: 'multiOptions',
		options: WEBHOOK_TRIGGER_OPTIONS,
		default: ['after_booking_scheduled'],
		required: true,
		description: 'The booking changes that call the URL',
		displayOptions: { show: show(['create', 'update']) },
	},
	{
		displayName: 'Enabled',
		name: 'webhookEnabled',
		description: 'Whether FluentBooking calls the URL',
		type: 'boolean',
		default: true,
		displayOptions: { show: show(['create', 'update']) },
	},
	{
		displayName: 'Method',
		name: 'webhookMethod',
		type: 'options',
		options: [
			{ name: 'DELETE', value: 'DELETE' },
			{ name: 'GET', value: 'GET' },
			{ name: 'PATCH', value: 'PATCH' },
			{ name: 'POST', value: 'POST' },
			{ name: 'PUT', value: 'PUT' },
		],
		default: 'POST',
		description: 'The HTTP method. GET sends the data as query parameters.',
		displayOptions: { show: show(['create', 'update']) },
	},
	{
		displayName: 'Format',
		name: 'webhookFormat',
		type: 'options',
		options: [
			{ name: 'Form', value: 'FORM' },
			{ name: 'JSON', value: 'JSON' },
		],
		default: 'JSON',
		description: 'How the data is encoded. JSON applies to POST and PUT.',
		displayOptions: { show: show(['create', 'update']) },
	},
	{
		displayName: 'Data to Send',
		name: 'webhookBody',
		type: 'options',
		options: [
			{
				name: 'All Data',
				value: 'all_data',
				description: 'The booking (with its custom fields) and its event type',
			},
			{
				name: 'Selected Fields',
				value: 'selected_fields',
				description: "Only the fields listed in 'Fields'",
			},
		],
		default: 'all_data',
		displayOptions: { show: show(['create', 'update']) },
	},
	{
		...keyValue('Fields', 'webhookFields', 'The data sent when \'Data to Send\' is Selected Fields'),
		displayOptions: { show: { ...show(['create', 'update']), webhookBody: ['selected_fields'] } },
	},
	keyValue('Headers', 'webhookHeaders', 'Extra HTTP headers sent with each call'),
	...getManyFields(show(['getAll']), { paginated: false }),
];
