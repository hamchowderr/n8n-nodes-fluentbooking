import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

/**
 * Resource locators and option lists shared by the FluentBooking resources.
 * Each locator has a searchable list mode first (the default), then the modes
 * the API can address the record by. The modes are written out in full,
 * inside `modes`, so the linter sees them as locator modes.
 */

const idMode = (placeholder: string) => ({
	displayName: 'By ID',
	name: 'id',
	type: 'string' as const,
	placeholder,
	validation: [
		{
			type: 'regex' as const,
			properties: { regex: '^[0-9]+$', errorMessage: 'Enter a number, e.g. 12' },
		},
	],
});

/** A calendar (a host's booking page), by ID. */
export const calendarLocator: INodeProperties = {
	displayName: 'Calendar',
	name: 'calendarId',
	description: 'The calendar, by its numeric ID. Each host has one calendar holding their event types.',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select a calendar...',
			typeOptions: { searchListMethod: 'searchCalendars', searchable: true },
		},
		idMode('e.g. 1'),
	],
};

/**
 * An event type of the chosen calendar, by ID. The API calls event types
 * "events" or "slots"; the FluentBooking UI says "Event Type".
 */
export const eventLocator: INodeProperties = {
	displayName: 'Event Type',
	name: 'eventId',
	description: 'The event type, by its numeric ID. The list shows the event types of the chosen calendar.',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select an event type...',
			typeOptions: { searchListMethod: 'searchCalendarEvents', searchable: true },
		},
		idMode('e.g. 3'),
	],
};

/** Any event type on the site, by ID, for routes that take only the event ID. */
export const anyEventLocator: INodeProperties = {
	displayName: 'Event Type',
	name: 'eventId',
	description: "The event type, by its numeric ID. A booking's 'Event ID' field holds it.",
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select an event type...',
			typeOptions: { searchListMethod: 'searchEvents', searchable: true },
		},
		idMode('e.g. 3'),
	],
};

/** A booking, by ID. The API calls bookings "schedules". */
export const bookingLocator: INodeProperties = {
	displayName: 'Booking',
	name: 'bookingId',
	description: 'The booking, by its numeric ID',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select a booking...',
			typeOptions: { searchListMethod: 'searchBookings', searchable: true },
		},
		idMode('e.g. 42'),
	],
};

/** An availability schedule (a set of weekly hours), by ID. */
export const scheduleLocator: INodeProperties = {
	displayName: 'Availability Schedule',
	name: 'scheduleId',
	description: 'The availability schedule, by its numeric ID',
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			placeholder: 'Select a schedule...',
			typeOptions: { searchListMethod: 'searchSchedules', searchable: true },
		},
		idMode('e.g. 2'),
	],
};

export const WEEKDAY_OPTIONS: INodePropertyOptions[] = [
	{ name: 'Monday', value: 'mon' },
	{ name: 'Tuesday', value: 'tue' },
	{ name: 'Wednesday', value: 'wed' },
	{ name: 'Thursday', value: 'thu' },
	{ name: 'Friday', value: 'fri' },
	{ name: 'Saturday', value: 'sat' },
	{ name: 'Sunday', value: 'sun' },
];

/** Where the meeting happens. Values are FluentBooking's location types (free plugin). */
export const LOCATION_OPTIONS: INodePropertyOptions[] = [
	{ name: 'Attendee Phone Number', value: 'phone_guest', description: 'The host calls the attendee' },
	{
		name: 'Custom',
		value: 'custom',
		description: "A location described in 'Location Title' and 'Location Details'",
	},
	{
		name: 'In Person (Attendee Address)',
		value: 'in_person_guest',
		description: 'The attendee enters an address when booking',
	},
	{
		name: 'In Person (Organizer Address)',
		value: 'in_person_organizer',
		description: "The address in 'Location Details'",
	},
	{
		name: 'Online Meeting',
		value: 'online_meeting',
		description: "A video call at the link in 'Meeting Link'",
	},
	{
		name: 'Organizer Phone Number',
		value: 'phone_organizer',
		description: "The attendee calls the number in 'Host Phone Number'",
	},
];

export const BOOKING_STATUS_OPTIONS: INodePropertyOptions[] = [
	{
		name: 'Cancelled',
		value: 'cancelled',
		description: "Cancel the booking. The 'Reason' is shown to the attendee.",
	},
	{ name: 'Completed', value: 'completed', description: 'The meeting took place' },
	{ name: 'No Show', value: 'no_show', description: "The attendee didn't come" },
	{
		name: 'Rejected',
		value: 'rejected',
		description: "Decline a booking that waits for approval. The 'Reason' is sent to the attendee.",
	},
	{
		name: 'Scheduled',
		value: 'scheduled',
		description: 'Confirm the booking (approve a pending one, or mark a pending payment as paid)',
	},
];

/** Booking list periods, as the FluentBooking bookings screen's tabs. */
export const BOOKING_PERIOD_OPTIONS: INodePropertyOptions[] = [
	{ name: 'All', value: 'all', description: 'Every booking, latest start time first' },
	{
		name: 'Cancelled',
		value: 'cancelled',
		description: 'Cancelled and rejected bookings, most recently changed first',
	},
	{
		name: 'Completed',
		value: 'completed',
		description: 'Bookings marked completed or already over, most recently changed first',
	},
	{
		name: 'Latest Bookings',
		value: 'latest_bookings',
		description: 'Every booking, most recently made first',
	},
	{ name: 'No Show', value: 'no_show' },
	{ name: 'Pending', value: 'pending', description: 'Bookings that wait for approval or payment' },
	{
		name: 'Upcoming',
		value: 'upcoming',
		description: 'Scheduled bookings that have not ended, soonest first',
	},
];
