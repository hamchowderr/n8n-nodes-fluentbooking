import { randomBytes, timingSafeEqual } from 'crypto';
import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
	type JsonObject,
} from 'n8n-workflow';
import { listSearch } from '../Fluentbooking/listSearch';
import { WEBHOOK_TRIGGER_OPTIONS } from '../Fluentbooking/resources/eventTypeWebhook';
import { pathSegment } from '../Fluentbooking/shared/connection';
import { calendarLocator, eventLocator } from '../Fluentbooking/shared/descriptions';
import { fluentApiRequest, getPath } from '../Fluentbooking/shared/transport';

/**
 * Webhook trigger on FluentBooking Pro's outgoing webhooks. A webhook feed
 * belongs to one event type and its body doesn't say which trigger fired, so
 * the node registers one feed per chosen trigger and puts the trigger in the
 * URL's `event` query parameter. Each feed sends a secret header, checked on
 * every delivery.
 */

/** Header every feed sends; its value is the secret made at activation. */
export const DELIVERY_HEADER = 'X-N8n-Webhook-Secret';

export interface StoredFeeds {
	feedIds?: number[];
	secret?: string;
}

export function sameSecret(received: unknown, expected: string | undefined): boolean {
	if (!expected || typeof received !== 'string') return false;
	const a = Buffer.from(received);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

/** The URL a feed calls for one trigger. */
export function feedUrl(webhookUrl: string, trigger: string): string {
	return `${webhookUrl}${webhookUrl.includes('?') ? '&' : '?'}event=${encodeURIComponent(trigger)}`;
}

function feedsPath(this: IHookFunctions): string {
	const calendarId = this.getNodeParameter('calendarId', undefined, { extractValue: true });
	const eventId = this.getNodeParameter('eventId', undefined, { extractValue: true });
	return `/calendars/${pathSegment(calendarId)}/events/${pathSegment(eventId)}/webhooks`;
}

async function listFeeds(this: IHookFunctions, path: string): Promise<IDataObject[]> {
	const response = await fluentApiRequest.call(this, 'GET', path, {}, undefined, {
		expectKey: 'feeds',
	});
	return (getPath(response, 'feeds') as IDataObject[] | undefined) ?? [];
}

const requestUrlOf = (feed: IDataObject) => String(getPath(feed, 'settings.request_url') ?? '');

export class FluentbookingProTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentBooking Pro Trigger',
		name: 'fluentbookingProTrigger',
		icon: {
			light: 'file:../../icons/fluentbooking.svg',
			dark: 'file:../../icons/fluentbooking.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description:
			'Starts the workflow at once when a booking is confirmed, cancelled, completed, rescheduled or rejected (FluentBooking Pro)',
		defaults: {
			name: 'FluentBooking Pro Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'fluentbookingApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'Needs FluentBooking Pro, and a public n8n URL: FluentBooking does not call local or internal addresses. The node adds a webhook to the event type when the workflow is activated and removes it when the workflow is deactivated. On sites without Pro, use the FluentBooking Trigger node, which polls.',
				name: 'proNotice',
				type: 'notice',
				default: '',
			},
			calendarLocator,
			eventLocator,
			{
				displayName: 'Trigger On',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: WEBHOOK_TRIGGER_OPTIONS,
				default: ['after_booking_scheduled'],
				description:
					"Booking changes that start the workflow. 'Booking Confirmed' fires for new bookings that need no approval and when a host approves one.",
			},
		],
	};

	methods = {
		listSearch: {
			searchCalendars: listSearch.searchCalendars,
			searchCalendarEvents: listSearch.searchCalendarEvents,
		},
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node') as StoredFeeds;
				const webhookUrl = this.getNodeWebhookUrl('default') as string;
				const path = feedsPath.call(this);
				const ours = (await listFeeds.call(this, path)).filter((feed) =>
					requestUrlOf(feed).startsWith(feedUrl(webhookUrl, '')),
				);
				if (!ours.length) return false;
				const events = this.getNodeParameter('events') as string[];
				const ids = ours.map((feed) => Number(feed.id));
				const current =
					!!stored.secret &&
					stored.feedIds?.length === events.length &&
					stored.feedIds.every((id) => ids.includes(id)) &&
					ours.length === events.length;
				if (current) return true;
				// Left by an earlier activation, or the triggers changed: replace them.
				for (const feed of ours) {
					await fluentApiRequest.call(this, 'DELETE', `${path}/${pathSegment(feed.id)}`);
				}
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const events = this.getNodeParameter('events') as string[];
				if (!events.length) {
					throw new NodeOperationError(
						this.getNode(),
						"Choose at least one booking change in 'Trigger On'",
						{ description: 'FluentBooking calls the workflow only for the changes listed.' },
					);
				}
				const webhookUrl = this.getNodeWebhookUrl('default') as string;
				const path = feedsPath.call(this);
				const secret = randomBytes(24).toString('hex');
				const workflowId = this.getWorkflow().id ?? '';
				const feedIds: number[] = [];
				try {
					for (const trigger of events) {
						const name = WEBHOOK_TRIGGER_OPTIONS.find((o) => o.value === trigger)?.name ?? trigger;
						const response = await fluentApiRequest.call(
							this,
							'POST',
							path,
							{},
							{
								webhook: {
									id: 0,
									settings: {
										name: `n8n workflow ${workflowId}: ${name}`,
										request_url: feedUrl(webhookUrl, trigger),
										event_triggers: [trigger],
										enabled: true,
										request_method: 'POST',
										request_format: 'JSON',
										request_body: 'all_data',
										fields: [{ key: '', value: '' }],
										with_header: 'yup',
										request_headers: [{ key: DELIVERY_HEADER, value: secret }],
									},
								},
							},
							{ expectKey: 'id' },
						);
						feedIds.push(Number(getPath(response, 'id')));
					}
				} catch (error) {
					// Don't leave half the feeds behind.
					for (const id of feedIds) {
						await fluentApiRequest
							.call(this, 'DELETE', `${path}/${pathSegment(id)}`)
							.catch(() => undefined);
					}
					throw error instanceof NodeApiError
						? error
						: new NodeApiError(this.getNode(), error as JsonObject);
				}
				const stored = this.getWorkflowStaticData('node') as StoredFeeds;
				stored.feedIds = feedIds;
				stored.secret = secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node') as StoredFeeds;
				const path = feedsPath.call(this);
				for (const id of stored.feedIds ?? []) {
					await fluentApiRequest.call(this, 'DELETE', `${path}/${pathSegment(id)}`);
				}
				delete stored.feedIds;
				delete stored.secret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const stored = this.getWorkflowStaticData('node') as StoredFeeds;
		const received = this.getHeaderData()[DELIVERY_HEADER.toLowerCase()];
		if (!sameSecret(received, stored.secret)) {
			const response = this.getResponseObject();
			response.status(401).json({ message: 'Missing or wrong webhook secret' });
			return { noWebhookResponse: true };
		}
		const event = String((this.getQueryData() as IDataObject).event ?? '');
		const body = this.getBodyData();
		return { workflowData: [this.helpers.returnJsonArray({ event, ...body })] };
	}
}
