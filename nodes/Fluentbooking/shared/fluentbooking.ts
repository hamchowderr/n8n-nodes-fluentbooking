import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	PreSendAction,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

/**
 * FluentBooking request shapes that one n8n parameter can't express on its own:
 * the weekly hours object, an event type's location list and the
 * `Y-m-d H:i:s` wall-clock time the booking routes take.
 */

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function setPath(target: IDataObject, path: string, value: unknown): void {
	const keys = path.split('.');
	let current = target;
	for (const key of keys.slice(0, -1)) {
		if (!current[key] || typeof current[key] !== 'object') current[key] = {};
		current = current[key] as IDataObject;
	}
	current[keys[keys.length - 1]] = value as IDataObject;
}

function withBody(
	requestOptions: IHttpRequestOptions,
	path: string,
	value: unknown,
): IHttpRequestOptions {
	const body = { ...((requestOptions.body as IDataObject) ?? {}) };
	// An empty path spreads an object into the body root (for routes whose fields are top-level).
	if (path === '' && value && typeof value === 'object' && !Array.isArray(value)) {
		Object.assign(body, value as IDataObject);
	} else {
		setPath(body, path, value);
	}
	return { ...requestOptions, body };
}

function itemIndexOf(context: IExecuteSingleFunctions): number {
	try {
		return context.getItemIndex();
	} catch {
		return 0;
	}
}

/** `9:00` or `09:00` → `09:00`; anything else is refused. */
export function clockTime(value: unknown): string | undefined {
	const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? '').trim());
	return match ? `${match[1].padStart(2, '0')}:${match[2]}` : undefined;
}

/**
 * FluentBooking's weekly hours: every weekday, enabled with one start–end slot
 * on the chosen days and disabled on the rest. The times are in the time zone
 * the route converts from (the calendar's or the schedule's).
 */
export function weeklySchedules(days: string[], start: string, end: string): IDataObject {
	const schedule: IDataObject = {};
	for (const day of WEEKDAYS) {
		const enabled = days.includes(day);
		schedule[day] = { enabled, slots: enabled ? [{ start, end }] : [] };
	}
	return schedule;
}

/**
 * preSend factory: builds the weekly hours from the 'Available Days',
 * 'Start Time' and 'End Time' parameters and puts them at `path` in the body.
 */
export function weeklyHoursToBody(path: string): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const days = this.getNodeParameter('days', []) as string[];
		const start = clockTime(this.getNodeParameter('startTime', ''));
		const end = clockTime(this.getNodeParameter('endTime', ''));
		const itemIndex = itemIndexOf(this);
		if (!start || !end) {
			throw new NodeOperationError(
				this.getNode(),
				"'Start Time' and 'End Time' need a time such as 09:00",
				{
					description: 'Enter both times in 24-hour HH:MM format.',
					itemIndex,
				},
			);
		}
		if (start >= end) {
			throw new NodeOperationError(this.getNode(), "'End Time' must be later than 'Start Time'", {
				description: 'Enter hours within one day, e.g. 09:00 to 17:00.',
				itemIndex,
			});
		}
		return withBody(requestOptions, path, weeklySchedules(days, start, end));
	};
}

/** One FluentBooking location from the location parameters. */
export function locationSetting(values: {
	type: string;
	title?: string;
	details?: string;
	meetingLink?: string;
	hostPhoneNumber?: string;
}): IDataObject {
	const location: IDataObject = { type: values.type, title: values.title ?? '' };
	if (values.type === 'online_meeting') location.meeting_link = values.meetingLink ?? '';
	if (values.type === 'custom' || values.type === 'in_person_organizer') {
		location.description = values.details ?? '';
	}
	if (values.type === 'phone_organizer') location.host_phone_number = values.hostPhoneNumber ?? '';
	return location;
}

/**
 * preSend factory: puts the event type's location, from the 'Location' parameters,
 * at `path` in the body as FluentBooking's one-entry `location_settings` list.
 */
export function locationToBody(path: string): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const type = this.getNodeParameter('locationType', 'online_meeting') as string;
		const location = locationSetting({
			type,
			// Calendar > Create keeps an optional title in 'Additional Fields' from version 2.
			title: (this.getNodeParameter('locationTitle', '') ||
				this.getNodeParameter('additionalFields.locationTitle', '')) as string,
			details: this.getNodeParameter('locationDetails', '') as string,
			meetingLink: this.getNodeParameter('meetingLink', '') as string,
			hostPhoneNumber: this.getNodeParameter('hostPhoneNumber', '') as string,
		});
		return withBody(requestOptions, path, [location]);
	};
}

const OFFSET = /(Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Turns a date-time into the `Y-m-d H:i:s` wall-clock time FluentBooking reads
 * in `timeZone`. A value with an offset or `Z` is an instant: it is shown in
 * `timeZone`. A value without one is taken as already in `timeZone`.
 */
export function wallClockTime(value: string, timeZone: string): string | undefined {
	const text = value.trim();
	if (!OFFSET.test(text)) {
		const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2})?/.exec(text);
		return match ? `${match[1]} ${match[2]}${match[3] ?? ':00'}` : undefined;
	}
	const instant = new Date(text);
	if (Number.isNaN(instant.getTime())) return undefined;
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23',
	}).formatToParts(instant);
	const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
	return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}:${part('second')}`;
}

/**
 * preSend: sends 'Start Time' as `event_time` and 'Time Zone' as `timezone`,
 * the pair the create and reschedule routes read.
 */
export const eventTimeToBody: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const timeZone = String(this.getNodeParameter('timezone', 'UTC') || 'UTC').trim();
	const raw = String(this.getNodeParameter('eventTime', '') ?? '');
	const itemIndex = itemIndexOf(this);
	let eventTime: string | undefined;
	try {
		eventTime = wallClockTime(raw, timeZone);
	} catch {
		throw new NodeOperationError(this.getNode(), `'${timeZone}' isn't a time zone`, {
			description: "Enter an IANA time zone in 'Time Zone', e.g. America/New_York or UTC.",
			itemIndex,
		});
	}
	if (!eventTime) {
		throw new NodeOperationError(this.getNode(), `'${raw}' isn't a date and time`, {
			description: "Enter 'Start Time' as a date and time, e.g. 2026-12-07 10:00:00.",
			itemIndex,
		});
	}
	const body = {
		...((requestOptions.body as IDataObject) ?? {}),
		event_time: eventTime,
		timezone: timeZone,
	};
	return { ...requestOptions, body };
};

/** postReceive helper: one item per bookable time from `available_slots` (date → slots). */
export function flattenSlots(availableSlots: unknown, timeZone: unknown): IDataObject[] {
	const rows: IDataObject[] = [];
	if (!availableSlots || typeof availableSlots !== 'object') return rows;
	for (const [date, slots] of Object.entries(availableSlots as IDataObject)) {
		if (!Array.isArray(slots)) continue;
		for (const slot of slots as IDataObject[]) {
			rows.push({
				date,
				start: slot.start,
				end: slot.end,
				timezone: timeZone as string,
				remaining: slot.remaining,
			});
		}
	}
	return rows;
}

/**
 * preSend factory: parses a JSON parameter (an object, an array or a JSON
 * string) and puts it into the body under `path`. Used for the structures
 * FluentBooking saves as a whole, such as an event type's booking fields.
 */
export function jsonToBody(name: string, displayName: string, path: string): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const raw = this.getNodeParameter(name) as unknown;
		let value = raw;
		if (typeof raw === 'string') {
			try {
				value = JSON.parse(raw) as unknown;
			} catch {
				throw new NodeOperationError(this.getNode(), `'${displayName}' isn't valid JSON`, {
					description: `Paste the value returned by the matching Get operation and edit it there.`,
					itemIndex: itemIndexOf(this),
				});
			}
		}
		if (value === null || typeof value !== 'object') {
			throw new NodeOperationError(this.getNode(), `'${displayName}' needs a JSON object or list`, {
				description: `Paste the value returned by the matching Get operation and edit it there.`,
				itemIndex: itemIndexOf(this),
			});
		}
		return withBody(requestOptions, path, value);
	};
}

interface LimitRow {
	unit?: string;
	value?: number;
}

function limitGroup(rows: LimitRow[] | undefined): IDataObject {
	const limits = (rows ?? []).map((row) => ({
		unit: row.unit ?? 'per_day',
		value: row.value ?? 0,
	}));
	return { enabled: limits.length > 0, limits };
}

/**
 * preSend: builds the `settings` body of `POST …/events/{id}/limits`. The route
 * replaces all seven limit settings at once, so every one is sent, with
 * FluentBooking's own defaults for those left empty.
 */
export const eventLimitsToBody: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const get = <T>(name: string, fallback: T) => this.getNodeParameter(name, fallback) as T;
	const slotInterval = get<number>('slotInterval', 0);
	const lockTimezone = get<string>('lockTimezone', '').trim();
	const settings: IDataObject = {
		schedule_conditions: {
			value: get<number>('minimumNotice', 4),
			unit: get<string>('minimumNoticeUnit', 'hours'),
		},
		buffer_time_before: String(get<number>('bufferBefore', 0)),
		buffer_time_after: String(get<number>('bufferAfter', 0)),
		slot_interval: slotInterval ? String(slotInterval) : '',
		booking_frequency: limitGroup(get<{ limit?: LimitRow[] }>('frequencyLimits', {}).limit),
		booking_duration: limitGroup(get<{ limit?: LimitRow[] }>('durationLimits', {}).limit),
		lock_timezone: { enabled: lockTimezone !== '', timezone: lockTimezone },
	};
	return withBody(requestOptions, 'settings', settings);
};
