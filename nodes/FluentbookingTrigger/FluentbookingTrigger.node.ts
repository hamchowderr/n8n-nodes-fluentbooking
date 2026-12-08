import {
	NodeConnectionTypes,
	type IDataObject,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type IPollFunctions,
} from 'n8n-workflow';
import { listSearch } from '../Fluentbooking/listSearch';
import { WEBHOOK_TRIGGER_OPTIONS } from '../Fluentbooking/resources/eventTypeWebhook';
import { calendarLocator, eventLocator } from '../Fluentbooking/shared/descriptions';
import { fluentApiRequest, getPath } from '../Fluentbooking/shared/transport';
import { webhook, webhookMethods } from './webhook';

/**
 * One trigger, two modes (n8n allows one trigger node per package).
 *
 * Polling works on every site. Free FluentBooking has no outgoing webhooks
 * (they come with Pro), so each event is the bookings list in an order that puts the newest
 * change first: `latest_bookings` sorts by `created_at`, `cancelled` by
 * `updated_at`. Those times have one-second resolution, so the cursor is the
 * newest time seen plus the booking IDs seen at that second.
 */
interface PollEvent {
	period: string;
	/** The time field the list is sorted on, newest first. */
	timeField: string;
}

const EVENTS: Record<string, PollEvent> = {
	newBooking: { period: 'latest_bookings', timeField: 'created_at' },
	bookingCancelled: { period: 'cancelled', timeField: 'updated_at' },
};

/**
 * Webhook mode registers FluentBooking Pro webhook feeds (see `webhook.ts`).
 * n8n skips a webhook whose method is empty, so polling mode registers none,
 * and `poll()` returns nothing in webhook mode.
 */
const isWebhookMode = '$parameter["mode"] === "webhook"';

export interface Cursor {
	/**
	 * The newest time seen, as the site returns it: ISO 8601 in UTC, such as
	 * `2026-12-05T19:48:37+00:00`, which sorts as a string. Empty: nothing existed yet.
	 */
	time: string;
	/** IDs of the bookings seen at `time`. */
	ids: string[];
}

const PAGE_SIZE = 50;
const MAX_PAGES = 20;

const idOf = (record: IDataObject) => String(record.id ?? '');
const timeOf = (record: IDataObject, field: string) => String(record[field] ?? '');

/** Whether a booking came after the cursor. The site's UTC timestamps sort as strings. */
export function isNew(record: IDataObject, cursor: Cursor, timeField: string): boolean {
	const time = timeOf(record, timeField);
	if (time > cursor.time) return true;
	return time === cursor.time && !cursor.ids.includes(idOf(record));
}

/** The cursor after `records` (any order) were emitted. */
export function advance(cursor: Cursor, records: IDataObject[], timeField: string): Cursor {
	let next = { ...cursor, ids: [...cursor.ids] };
	for (const record of records) {
		const time = timeOf(record, timeField);
		const id = idOf(record);
		if (time > next.time) next = { time, ids: [id] };
		else if (time === next.time && !next.ids.includes(id)) next.ids.push(id);
	}
	return next;
}

/** The calendar filter of polling mode: top level in version 1, under Options from version 2. */
function pollCalendar(this: IPollFunctions): string {
	if (this.getNode().typeVersion < 2) {
		return String(this.getNodeParameter('calendarId', '', { extractValue: true }) ?? '').trim();
	}
	const options = this.getNodeParameter('options', {}) as IDataObject;
	const calendar = options.calendarId;
	const value =
		calendar && typeof calendar === 'object' ? (calendar as IDataObject).value : calendar;
	return String(value ?? '').trim();
}

const pollingOnly = { mode: ['polling'] };
const webhookOnly = { mode: ['webhook'] };

export class FluentbookingTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentBooking Trigger',
		name: 'fluentbookingTrigger',
		icon: {
			light: 'file:../../icons/fluentbooking.svg',
			dark: 'file:../../icons/fluentbooking.dark.svg',
		},
		group: ['trigger'],
		version: [1, 2],
		defaultVersion: 2,
		subtitle:
			'={{$parameter["mode"] === "webhook" ? $parameter["events"].join(", ") : $parameter["event"]}}',
		description:
			'Starts the workflow when someone books a meeting, or a booking is cancelled, rescheduled or completed',
		defaults: {
			name: 'FluentBooking Trigger',
		},
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'fluentbookingApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: `={{${isWebhookMode} ? "POST" : ""}}`,
				responseMode: 'onReceived',
				path: 'webhook',
				ndvHideUrl: `={{!(${isWebhookMode})}}`,
				ndvHideMethod: true,
			},
		],
		properties: [
			{
				displayName: 'Mode',
				name: 'mode',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Polling',
						value: 'polling',
						description:
							"Checks for new and cancelled bookings at the 'Poll Times'. Works on every site.",
					},
					{
						name: 'Webhook (FluentBooking Pro)',
						value: 'webhook',
						description:
							'FluentBooking calls the workflow the moment a booking changes. Needs FluentBooking Pro and an n8n URL the WordPress site can reach. The node adds the webhook when the workflow is activated and removes it when it is deactivated.',
					},
				],
				default: 'polling',
				description:
					"How the trigger learns about bookings. 'Poll Times' applies to polling mode only.",
			},
			// Polling mode.
			{
				displayName: 'Trigger On',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Booking Cancelled',
						value: 'bookingCancelled',
						description: 'A booking is cancelled or rejected',
					},
					{
						name: 'New Booking',
						value: 'newBooking',
						description: 'Someone books a meeting, or one is added for them',
					},
				],
				default: 'newBooking',
				required: true,
				displayOptions: { show: pollingOnly },
			},
			{
				...calendarLocator,
				description:
					'Only bookings on this calendar. Leave empty for every calendar. The trigger sees the bookings the connected user can see: connect a WordPress administrator to get every calendar.',
				required: false,
				displayOptions: { show: { ...pollingOnly, '@version': [1] } },
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { ...pollingOnly, '@version': [2] } },
				options: [
					{
						...calendarLocator,
						description:
							'Only bookings on this calendar. Without it the trigger watches every calendar the connected user can see: connect a WordPress administrator to get every calendar.',
						required: false,
					},
				],
			},
			// Webhook mode.
			{ ...calendarLocator, displayOptions: { show: webhookOnly } },
			{ ...eventLocator, displayOptions: { show: webhookOnly } },
			{
				displayName: 'Trigger On',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: WEBHOOK_TRIGGER_OPTIONS,
				default: ['after_booking_scheduled'],
				description:
					"Booking changes that start the workflow. 'Booking Confirmed' fires for new bookings that need no approval and when a host approves one.",
				displayOptions: { show: webhookOnly },
			},
		],
	};

	methods = { listSearch };

	webhookMethods = webhookMethods;

	webhook = webhook;

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		if (this.getNodeParameter('mode', 'polling') === 'webhook') return null;
		const eventName = this.getNodeParameter('event') as string;
		const event = EVENTS[eventName];
		const calendar = pollCalendar.call(this);

		const staticData = this.getWorkflowStaticData('node');
		const key = `${eventName}:${calendar}`;
		const cursor = staticData[key] as Cursor | undefined;
		const fetchPage = async (page: number, perPage: number) => {
			const response = await fluentApiRequest.call(this, 'GET', '/schedules', {
				'filters[period]': event.period,
				...(calendar ? { 'filters[author]': calendar } : {}),
				page,
				per_page: perPage,
			});
			const records = getPath(response, 'schedules.data');
			return Array.isArray(records) ? (records as IDataObject[]) : [];
		};

		// Manual test: show the newest booking, without touching the cursor.
		if (this.getMode() === 'manual') {
			const [newest] = await fetchPage(1, 1);
			return newest ? [this.helpers.returnJsonArray([newest])] : null;
		}
		// First poll after activation: start after the newest bookings. A whole
		// page is read so every booking at the newest second goes into the cursor.
		if (!cursor) {
			const latest = await fetchPage(1, PAGE_SIZE);
			staticData[key] = advance({ time: '', ids: [] }, latest, event.timeField);
			return null;
		}

		const fresh: IDataObject[] = [];
		for (let page = 1; page <= MAX_PAGES; page++) {
			const records = await fetchPage(page, PAGE_SIZE);
			const newer = records.filter((record) => isNew(record, cursor, event.timeField));
			fresh.push(...newer);
			if (records.length < PAGE_SIZE || newer.length < records.length) break;
		}
		if (fresh.length === 0) return null;

		staticData[key] = advance(cursor, fresh, event.timeField);
		// Oldest first, so the workflow handles them in the order they happened.
		fresh.reverse();
		return [this.helpers.returnJsonArray(fresh)];
	}
}
