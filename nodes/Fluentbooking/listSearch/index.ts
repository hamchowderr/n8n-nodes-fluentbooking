import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
} from 'n8n-workflow';
import { fluentApiRequest, getPath } from '../shared/transport';

const SEARCH_PAGE_SIZE = 50;

function paginatorHasMore(paginator: unknown, page: number): boolean {
	const lastPage = Number(getPath(paginator, 'last_page') ?? 0);
	return lastPage > page;
}

function matches(label: string, filter?: string): boolean {
	return !filter || label.toLowerCase().includes(filter.toLowerCase());
}

/** The calendar ID chosen in the node, or '' when none is chosen yet. */
function chosenCalendarId(context: ILoadOptionsFunctions): string {
	try {
		const value = context.getCurrentNodeParameter('calendarId', { extractValue: true });
		return value === undefined || value === null ? '' : String(value);
	} catch {
		return '';
	}
}

function eventLabel(event: IDataObject, calendar?: IDataObject): string {
	const status = event.status && event.status !== 'active' ? `, ${String(event.status)}` : '';
	const owner = calendar ? `${String(calendar.title)}: ` : '';
	return `${owner}${String(event.title)} (${String(event.duration)} min${status})`;
}

/** Calendars, searched by the calendar's name or an event type's title (the API's own search). */
async function searchCalendars(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const page = paginationToken ? Number(paginationToken) : 1;
	const qs: IDataObject = { page, per_page: SEARCH_PAGE_SIZE };
	if (filter) qs['query[search]'] = filter;
	const response = await fluentApiRequest.call(this, 'GET', '/calendars', qs);
	const paginator = getPath(response, 'calendars');
	const records = (getPath(paginator, 'data') as IDataObject[] | undefined) ?? [];
	const results: INodeListSearchItems[] = records.map((calendar) => ({
		name: `${String(calendar.title)} (#${String(calendar.id)})`,
		value: String(calendar.id),
	}));
	return { results, paginationToken: paginatorHasMore(paginator, page) ? String(page + 1) : undefined };
}

/** Event types of the calendar chosen in 'Calendar' (the calendar's `slots`). */
async function searchCalendarEvents(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const calendarId = chosenCalendarId(this);
	if (!calendarId) return { results: [] };
	const response = await fluentApiRequest.call(
		this,
		'GET',
		`/calendars/${encodeURIComponent(calendarId)}`,
	);
	const events = (getPath(response, 'calendar.slots') as IDataObject[] | undefined) ?? [];
	const results = events
		.map((event) => ({ name: eventLabel(event), value: String(event.id) }))
		.filter((item) => matches(item.name, filter));
	return { results };
}

/** Every event type on the site, labelled with its calendar. */
async function searchEvents(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const page = paginationToken ? Number(paginationToken) : 1;
	const qs: IDataObject = { page, per_page: SEARCH_PAGE_SIZE };
	if (filter) qs['query[search]'] = filter;
	const response = await fluentApiRequest.call(this, 'GET', '/calendars', qs);
	const paginator = getPath(response, 'calendars');
	const calendars = (getPath(paginator, 'data') as IDataObject[] | undefined) ?? [];
	const results: INodeListSearchItems[] = [];
	for (const calendar of calendars) {
		for (const event of (calendar.slots as IDataObject[] | undefined) ?? []) {
			results.push({ name: eventLabel(event, calendar), value: String(event.id) });
		}
	}
	return { results, paginationToken: paginatorHasMore(paginator, page) ? String(page + 1) : undefined };
}

/** Bookings, newest first, searched by the API's own booking search (name, email). */
async function searchBookings(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const page = paginationToken ? Number(paginationToken) : 1;
	const qs: IDataObject = {
		page,
		per_page: SEARCH_PAGE_SIZE,
		'filters[period]': 'latest_bookings',
	};
	if (filter) qs.search = filter;
	const response = await fluentApiRequest.call(this, 'GET', '/schedules', qs);
	const paginator = getPath(response, 'schedules');
	const records = (getPath(paginator, 'data') as IDataObject[] | undefined) ?? [];
	const results: INodeListSearchItems[] = records.map((booking) => {
		const name = `${String(booking.first_name ?? '')} ${String(booking.last_name ?? '')}`.trim();
		const event = getPath(booking, 'calendar_event.title');
		return {
			name: `${name || String(booking.email)}${event ? `, ${String(event)}` : ''}, ${String(booking.start_time)} UTC (#${String(booking.id)})`,
			value: String(booking.id),
		};
	});
	return { results, paginationToken: paginatorHasMore(paginator, page) ? String(page + 1) : undefined };
}

/** Availability schedules. The route has no search, so each page is filtered here. */
async function searchSchedules(
	this: ILoadOptionsFunctions,
	filter?: string,
	paginationToken?: string,
): Promise<INodeListSearchResult> {
	const page = paginationToken ? Number(paginationToken) : 1;
	const response = await fluentApiRequest.call(this, 'GET', '/availability', {
		page,
		per_page: SEARCH_PAGE_SIZE,
	});
	const records = (getPath(response, 'availabilities.data') as IDataObject[] | undefined) ?? [];
	const total = Number(getPath(response, 'availabilities.total') ?? 0);
	const results = records
		.map((schedule) => ({
			name: `${String(schedule.title)} (${String(schedule.host_name)}, #${String(schedule.id)})`,
			value: String(schedule.id),
		}))
		.filter((item) => matches(item.name, filter));
	return {
		results,
		paginationToken: page * SEARCH_PAGE_SIZE < total ? String(page + 1) : undefined,
	};
}

export const listSearch = {
	searchCalendars,
	searchCalendarEvents,
	searchEvents,
	searchBookings,
	searchSchedules,
};
