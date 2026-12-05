import {
	NodeConnectionTypes,
	type IDataObject,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type IPollFunctions,
} from 'n8n-workflow';
import { listSearch } from '../Fluentbooking/listSearch';
import { calendarLocator } from '../Fluentbooking/shared/descriptions';
import { fluentApiRequest, getPath } from '../Fluentbooking/shared/transport';

/**
 * Polling trigger. Free FluentBooking has no outgoing webhooks (they come with
 * Pro), so each event is the bookings list in an order that puts the newest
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

export class FluentbookingTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentBooking Trigger',
		name: 'fluentbookingTrigger',
		icon: {
			light: 'file:../../icons/fluentbooking.svg',
			dark: 'file:../../icons/fluentbooking.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"]}}',
		description: 'Starts the workflow when someone books a meeting or a booking is cancelled',
		defaults: {
			name: 'FluentBooking Trigger',
		},
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'fluentbookingApi', required: true }],
		properties: [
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
			},
			{
				...calendarLocator,
				description: 'Only bookings on this calendar. Leave empty for every calendar.',
				required: false,
			},
			{
				displayName:
					'The trigger sees the bookings the connected user can see. Connect a WordPress administrator to get every calendar.',
				name: 'notice',
				type: 'notice',
				default: '',
			},
		],
	};

	methods = { listSearch };

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const eventName = this.getNodeParameter('event') as string;
		const event = EVENTS[eventName];
		const calendar = String(
			this.getNodeParameter('calendarId', '', { extractValue: true }) ?? '',
		).trim();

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
