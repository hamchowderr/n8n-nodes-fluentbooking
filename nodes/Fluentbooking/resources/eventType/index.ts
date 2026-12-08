import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
	PostReceiveAction,
} from 'n8n-workflow';
import {
	anyEventLocator,
	calendarLocator,
	eventLocator,
	LOCATION_OPTIONS,
	scheduleLocator,
	WEEKDAY_OPTIONS,
} from '../../shared/descriptions';
import {
	eventLimitsToBody,
	flattenSlots,
	jsonToBody,
	locationToBody,
	weeklyHoursToBody,
} from '../../shared/fluentbooking';
import {
	addToBody,
	operationRouting,
	outputFields,
	parameterToBody,
	optionalFields,
	forVersion,
} from '../../shared/routing';
import {
	eventTypeProFields,
	eventTypeProOperations,
	toOneOffTimeItems,
	unwrapSmsUnlessSmartCodes,
} from './pro';

/** Fields kept by 'Simplified' for an event type. */
const EVENT_SIMPLE_FIELDS = [
	'id',
	'title',
	'calendar_id',
	'duration',
	'status',
	'event_type',
	'description',
	'location_settings',
	'availability_id',
	'public_url',
];

/** Every field an event type has (free 2.6.0, live on nodes-lab, 2026-12-05), for 'Selected Fields'. */
const EVENT_ALL_FIELDS = [
	'author_profile',
	'availability_id',
	'availability_type',
	'calendar',
	'calendar_id',
	'color_schema',
	'created_at',
	'description',
	'duration',
	'event_type',
	'hash',
	'id',
	'is_display_spots',
	'location_heading',
	'location_settings',
	'location_type',
	'max_book_per_slot',
	'media_id',
	'public_url',
	'settings',
	'slug',
	'status',
	'title',
	'type',
	'updated_at',
	'user_id',
];

/** Periods for booking limits (FluentBooking 2.6.0 UI). */
const LIMIT_UNIT_OPTIONS = [
	{ name: 'Day', value: 'per_day' },
	{ name: 'Month', value: 'per_month' },
	{ name: 'Week', value: 'per_week' },
];

const resource = 'eventType';
const show = (operation: string[]) => ({ resource: [resource], operation });
const body = (property: string) => ({ send: { type: 'body' as const, property } });

/** postReceive: one item per bookable time, from `available_slots` (date → times). */
const toTimeItems: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const response = items[0]?.json ?? {};
	return flattenSlots(response.available_slots, response.timezone).map((json) => ({
		json: json as IDataObject,
	}));
};

/**
 * postReceive factory: unwraps `path`, unless the response also carries the
 * smart codes asked for with 'Include Smart Codes': then the whole response
 * is one item, so the codes aren't lost.
 */
const unwrapUnlessSmartCodes = (path: string): PostReceiveAction =>
	async function (
		this: IExecuteSingleFunctions,
		items: INodeExecutionData[],
	): Promise<INodeExecutionData[]> {
		const response = items[0]?.json ?? {};
		if (response.smart_codes !== undefined) return items;
		const value = response[path];
		if (Array.isArray(value)) return value.map((json) => ({ json: json as IDataObject }));
		return [{ json: (value ?? {}) as IDataObject }];
	};

export const eventTypeOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [
		{
			name: 'Change Status',
			value: 'changeStatus',
			action: 'Change event type status',
			description: 'Make an event type bookable (active) or not (draft)',
			routing: operationRouting({
				method: 'PUT',
				path: '/calendars/{calendarId}/events/{eventId}',
			}),
		},
		{
			name: 'Clone',
			value: 'clone',
			action: 'Clone event type',
			description:
				'Copy an event type with its settings, into the same calendar or another one. The copy is titled "(clone)".',
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/clone-event/{eventId}',
				rootProperty: 'slot',
				simplifyFields: EVENT_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Copy Email Notifications',
			value: 'copyNotifications',
			action: 'Copy event type email notifications',
			description: "Replace an event type's email notifications with those of another event type",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/email-notifications/clone',
				rootProperty: 'notifications',
			}),
		},
		{
			name: 'Copy SMS Notifications',
			value: 'copySmsNotifications',
			action: 'Copy event type SMS notifications',
			description:
				"Requires FluentBooking Pro. Replace an event type's SMS notifications with those of another event type.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/sms-notifications/clone',
				pro: true,
				postReceive: [unwrapSmsUnlessSmartCodes],
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create event type',
			description:
				"Add an event type to a calendar. Kinds other than one-to-one require FluentBooking Pro. It uses the host's default availability schedule; one-off kinds take their times from 'Set One-Off Times'.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events',
				rootProperty: 'slot',
				simplifyFields: EVENT_SIMPLE_FIELDS,
				preSend: [
					addToBody({
						settings: { schedule_type: 'weekly_schedules', weekly_schedules: {} },
					}),
					locationToBody('location_settings'),
				],
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete event type',
			description: 'Permanently remove an event type from its calendar',
			routing: operationRouting({
				method: 'DELETE',
				path: '/calendars/{calendarId}/events/{eventId}',
				deleted: true,
			}),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get event type',
			description: 'Retrieve an event type with its settings',
			routing: operationRouting({
				method: 'GET',
				path: '/calendars/{calendarId}/events/{eventId}',
				rootProperty: 'calendar_event',
				simplifyFields: EVENT_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Availability Options',
			value: 'getAvailabilityOptions',
			action: 'Get event type availability options',
			description: "List the availability schedules an event type can use, for 'Set Availability'",
			routing: operationRouting({
				method: 'GET',
				path: '/calendars/{calendarId}/events/{eventId}/availability',
			}),
		},
		{
			name: 'Get Available Times',
			value: 'getAvailableTimes',
			action: 'Get available times for event type',
			description:
				'List the times that can still be booked, from a start date to the end of that month. One item per time.',
			routing: operationRouting({
				method: 'GET',
				path: '/bookings/slots/{eventId}',
				postReceive: [toTimeItems],
			}),
		},
		{
			name: 'Get Booking Fields',
			value: 'getBookingFields',
			action: 'Get event type booking fields',
			description: 'List the questions the booking form of an event type asks',
			routing: operationRouting({
				method: 'GET',
				path: '/calendars/{calendarId}/events/{eventId}/booking-fields',
				postReceive: [unwrapUnlessSmartCodes('fields')],
			}),
		},
		{
			name: 'Get Booking Page',
			value: 'getBookingPage',
			action: 'Get event type booking page',
			description:
				'Retrieve what the public booking page of an active event type shows: its settings, host and open times',
			routing: operationRouting({ method: 'GET', path: '/bookings/event/{eventId}' }),
		},
		{
			name: 'Get Email Notifications',
			value: 'getNotifications',
			action: 'Get event type email notifications',
			description:
				'Retrieve the emails an event type sends (confirmation, reminder, cancellation and more)',
			routing: operationRouting({
				method: 'GET',
				path: '/calendars/{calendarId}/events/{eventId}/email-notifications',
				postReceive: [unwrapUnlessSmartCodes('notifications')],
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many event types',
			description: "List a calendar's event types",
			routing: operationRouting({
				method: 'GET',
				path: '/calendars/{calendarId}',
				rootProperty: 'calendar.slots',
				simplifyFields: EVENT_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get One-Off Times',
			value: 'getOneOffTimes',
			action: 'Get event type one off times',
			description:
				"Requires FluentBooking Pro. List the times the host is free to offer for a one-off event, the choices for 'Set One-Off Times', one item per time, in the host's time zone.",
			routing: operationRouting({
				method: 'GET',
				path: '/calendars/{calendarId}/events/{eventId}/event-available-slots',
				pro: true,
				postReceive: [toOneOffTimeItems],
			}),
		},
		{
			name: 'Get Payment Settings',
			value: 'getPaymentSettings',
			action: 'Get event type payment settings',
			description:
				"Retrieve an event type's payment settings and which payment methods the site has set up",
			routing: operationRouting({
				method: 'GET',
				path: '/calendars/{calendarId}/events/{eventId}/payment-settings',
			}),
		},
		{
			name: 'Get SMS Notifications',
			value: 'getSmsNotifications',
			action: 'Get event type SMS notifications',
			description:
				'Requires FluentBooking Pro. Retrieve the text messages an event type sends through Twilio, keyed by name.',
			routing: operationRouting({
				method: 'GET',
				path: '/calendars/{calendarId}/events/{eventId}/sms-notifications',
				pro: true,
				postReceive: [unwrapSmsUnlessSmartCodes],
			}),
		},
		{
			name: 'Get by ID',
			value: 'getById',
			action: 'Get event type by ID',
			description: 'Retrieve an event type by its ID alone, with its calendar and host profile',
			routing: operationRouting({
				method: 'GET',
				path: '/events/{eventId}',
				rootProperty: 'calendar_event',
				simplifyFields: EVENT_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Set Advanced Settings',
			value: 'setAdvancedSettings',
			action: 'Set event type advanced settings',
			description:
				"Requires FluentBooking Pro. Replace an event type's slug, booking title, redirect, confirmation, multiple-booking and cancel or reschedule rules.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/advanced-settings',
				pro: true,
				rootProperty: 'event',
				preSend: [jsonToBody('advancedSettings', 'Advanced Settings', '')],
			}),
		},
		{
			name: 'Set Availability',
			value: 'setAvailability',
			action: 'Set availability for event type',
			description:
				'Choose when an event type can be booked: an availability schedule, or its own weekly hours',
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/availability',
				rootProperty: 'event',
				simplifyFields: EVENT_SIMPLE_FIELDS,
				preSend: [addToBody({ schedule_type: 'weekly_schedules', range_type: 'range_days' })],
			}),
		},
		{
			name: 'Set Hosts',
			value: 'setHosts',
			action: 'Set event type hosts',
			description:
				'Requires FluentBooking Pro. Choose the team members who host an event type, and optionally its organizer.',
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/assignments',
				pro: true,
				rootProperty: 'event',
			}),
		},
		{
			name: 'Set Limits',
			value: 'setLimits',
			action: 'Set event type limits',
			description:
				"Set an event type's minimum notice, buffers, time slot interval, booking limits and locked time zone",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/limits',
				rootProperty: 'event',
				simplifyFields: EVENT_SIMPLE_FIELDS,
				preSend: [eventLimitsToBody],
			}),
		},
		{
			name: 'Set One-Off Times',
			value: 'setOneOffTimes',
			action: 'Set event type one off times',
			description:
				"Requires FluentBooking Pro. Replace the dates and times a one-off event offers. Refused once it's booked.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/event-availability',
				pro: true,
				rootProperty: 'event',
			}),
		},
		{
			name: 'Set Recurrence',
			value: 'setRecurrence',
			action: 'Set event type recurrence',
			description:
				'Requires FluentBooking Pro. Make one booking of an event type repeat daily, weekly, monthly or yearly, or turn that off.',
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/recurring-settings',
				pro: true,
				rootProperty: 'event',
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update event type',
			description:
				"Replace an event type's details: title, duration, status, description and location. A description left empty is cleared.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/details',
				rootProperty: 'event',
				simplifyFields: EVENT_SIMPLE_FIELDS,
				preSend: [locationToBody('location_settings')],
			}),
		},
		{
			name: 'Update Booking Fields',
			value: 'updateBookingFields',
			action: 'Update event type booking fields',
			description:
				"Replace the questions the booking form of an event type asks. Start from 'Get Booking Fields'.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/booking-fields',
				preSend: [jsonToBody('bookingFields', 'Booking Fields', 'booking_fields')],
			}),
		},
		{
			name: 'Update Email Notifications',
			value: 'updateNotifications',
			action: 'Update event type email notifications',
			description: "Replace the emails an event type sends. Start from 'Get Email Notifications'.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/email-notifications',
				preSend: [jsonToBody('notifications', 'Notifications', 'notifications')],
			}),
		},
		{
			name: 'Update Payment Settings',
			value: 'updatePaymentSettings',
			action: 'Update event type payment settings',
			description:
				"Requires FluentBooking Pro. Replace how an event type takes payment. Start from 'Get Payment Settings'.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/payment-settings',
				pro: true,
				preSend: [jsonToBody('paymentSettings', 'Payment Settings', 'settings')],
			}),
		},
		{
			name: 'Update SMS Notifications',
			value: 'updateSmsNotifications',
			action: 'Update event type SMS notifications',
			description:
				"Requires FluentBooking Pro. Replace the text messages an event type sends. Start from 'Get SMS Notifications'.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events/{eventId}/sms-notifications',
				pro: true,
				preSend: [jsonToBody('smsNotifications', 'SMS Notifications', 'notifications')],
			}),
		},
	],
	default: 'getAll',
};

const withLocation = ['create', 'update'];

export const eventTypeFields: INodeProperties[] = [
	{
		...calendarLocator,
		displayOptions: {
			show: show([
				'changeStatus',
				'clone',
				'copyNotifications',
				'create',
				'delete',
				'get',
				'getAll',
				'getAvailabilityOptions',
				'getBookingFields',
				'getNotifications',
				'getPaymentSettings',
				'setAvailability',
				'setLimits',
				'update',
				'updateBookingFields',
				'updateNotifications',
				...eventTypeProOperations,
			]),
		},
	},
	{
		...eventLocator,
		displayOptions: {
			show: show([
				'changeStatus',
				'clone',
				'copyNotifications',
				'delete',
				'get',
				'getAvailabilityOptions',
				'getAvailableTimes',
				'getBookingFields',
				'getNotifications',
				'getPaymentSettings',
				'setAvailability',
				'setLimits',
				'update',
				'updateBookingFields',
				'updateNotifications',
				...eventTypeProOperations,
			]),
		},
	},
	{
		...anyEventLocator,
		displayOptions: { show: show(['getBookingPage', 'getById']) },
	},
	{
		displayName: 'Copy From Event Type ID',
		name: 'fromEventId',
		description: 'The ID of the event type whose notifications are copied',
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['copyNotifications', 'copySmsNotifications']) },
		routing: body('from_event_id'),
	},
	{
		displayName: 'Options',
		name: 'smartCodeOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['getBookingFields', 'getNotifications', 'getSmsNotifications']) },
		options: [
			{
				displayName: 'Include Smart Codes',
				name: 'smartCodes',
				description:
					'Whether to also return the smart codes (placeholders such as {{guest.full_name}}) emails and fields can use. The result then has one item with the list and the codes.',
				type: 'boolean',
				default: false,
				routing: {
					send: {
						type: 'query',
						property: 'with[]',
						value: '={{ $value ? "smart_codes" : undefined }}',
					},
				},
			},
		],
	},
	{
		displayName: 'Booking Fields',
		name: 'bookingFields',
		description:
			"The full list of booking form fields, as 'Get Booking Fields' returns it. Fields left out are removed.",
		type: 'json',
		default: '[]',
		required: true,
		displayOptions: { show: show(['updateBookingFields']) },
	},
	{
		displayName: 'Notifications',
		name: 'notifications',
		description:
			"Every email notification, keyed by name, as 'Get Email Notifications' returns it. A notification left out goes back to FluentBooking's default.",
		type: 'json',
		default: '{}',
		required: true,
		displayOptions: { show: show(['updateNotifications']) },
	},

	// Set Limits
	{
		displayName: 'Minimum Notice',
		name: 'minimumNotice',
		description: "How far ahead people must book. FluentBooking's default is 4 hours.",
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 4,
		displayOptions: { show: show(['setLimits']) },
	},
	{
		displayName: 'Minimum Notice Unit',
		name: 'minimumNoticeUnit',
		type: 'options',
		options: [
			{ name: 'Days', value: 'days' },
			{ name: 'Hours', value: 'hours' },
			{ name: 'Minutes', value: 'minutes' },
		],
		default: 'hours',
		displayOptions: { show: show(['setLimits']) },
	},
	{
		displayName: 'Buffer Before (Minutes)',
		name: 'bufferBefore',
		description: 'Free time kept before each meeting',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		displayOptions: { show: show(['setLimits']) },
	},
	{
		displayName: 'Buffer After (Minutes)',
		name: 'bufferAfter',
		description: 'Free time kept after each meeting',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		displayOptions: { show: show(['setLimits']) },
	},
	{
		displayName: 'Time Slot Interval (Minutes)',
		name: 'slotInterval',
		description: 'Minutes between the start times offered. 0 uses the event length.',
		type: 'number',
		typeOptions: { minValue: 0 },
		default: 0,
		displayOptions: { show: show(['setLimits']) },
	},
	{
		displayName: 'Booking Frequency Limits',
		name: 'frequencyLimits',
		description:
			'The most bookings the event type takes per day, week or month. None turns the limit off.',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Limit',
		default: {},
		displayOptions: { show: show(['setLimits']) },
		options: [
			{
				displayName: 'Limit',
				name: 'limit',
				values: [
					{
						displayName: 'Per',
						name: 'unit',
						type: 'options',
						options: LIMIT_UNIT_OPTIONS,
						default: 'per_day',
					},
					{
						displayName: 'Bookings',
						name: 'value',
						type: 'number',
						typeOptions: { minValue: 1 },
						default: 5,
					},
				],
			},
		],
	},
	{
		displayName: 'Booking Duration Limits',
		name: 'durationLimits',
		description:
			'The most minutes of meetings the event type takes per day, week or month. None turns the limit off.',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Limit',
		default: {},
		displayOptions: { show: show(['setLimits']) },
		options: [
			{
				displayName: 'Limit',
				name: 'limit',
				values: [
					{
						displayName: 'Per',
						name: 'unit',
						type: 'options',
						options: LIMIT_UNIT_OPTIONS,
						default: 'per_day',
					},
					{
						displayName: 'Minutes',
						name: 'value',
						type: 'number',
						typeOptions: { minValue: 1 },
						default: 120,
					},
				],
			},
		],
	},
	{
		displayName: 'Lock Time Zone',
		name: 'lockTimezone',
		description:
			"Show the booking page in this IANA time zone only, whatever the visitor's. Leave empty to let visitors choose.",
		type: 'string',
		default: '',
		placeholder: 'e.g. America/New_York',
		displayOptions: { show: show(['setLimits']) },
	},

	// Create and Update
	{
		displayName: 'Title',
		name: 'eventTitle',
		description: 'The event type name attendees see, e.g. 30 Minute Meeting',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. 30 Minute Meeting',
		displayOptions: { show: show(withLocation) },
		routing: body('title'),
	},
	{
		displayName: 'Duration (Minutes)',
		name: 'eventDuration',
		description: 'How long each meeting lasts, at least 5 minutes',
		type: 'number',
		typeOptions: { minValue: 5 },
		default: 30,
		required: true,
		displayOptions: { show: show(withLocation) },
		routing: body('duration'),
	},
	{
		displayName: 'Kind',
		name: 'eventKind',
		description:
			'What sort of meeting the event type books. Every kind but One-to-One requires FluentBooking Pro.',
		type: 'options',
		options: [
			{
				name: 'Collective',
				value: 'collective',
				description: 'All chosen hosts meet the attendee together',
			},
			{ name: 'Group', value: 'group', description: 'Several attendees book the same time' },
			{
				name: 'Group One-Off',
				value: 'group_event',
				description: 'A group meeting at one fixed time',
			},
			{
				name: 'One-Off',
				value: 'single_event',
				description: 'A one-to-one meeting offered only at chosen times',
			},
			{ name: 'One-to-One', value: 'single', description: 'One host meets one attendee' },
			{
				name: 'Round Robin',
				value: 'round_robin',
				description: 'The meeting goes to one of the chosen hosts in turn',
			},
		],
		default: 'single',
		displayOptions: { show: show(['create']) },
		routing: body('event_type'),
	},
	{
		displayName: 'Host User IDs',
		name: 'createTeamMembers',
		description:
			"WordPress user IDs of the hosts, separated by commas. Each must have FluentBooking access ('Get Others' on Host lists them).",
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. 1, 12',
		displayOptions: { show: { ...show(['create']), eventKind: ['collective', 'round_robin'] } },
		routing: {
			send: {
				type: 'body',
				property: 'settings.team_members',
				value: '={{ String($value).split(",").map(s => Number(s.trim())).filter(n => n) }}',
			},
		},
	},
	{
		displayName: 'Seats Per Time',
		name: 'maxBookPerSlot',
		description: 'How many attendees can book the same time',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 5,
		displayOptions: { show: { ...show(['create']), eventKind: ['group', 'group_event'] } },
		routing: body('max_book_per_slot'),
	},
	{
		displayName: 'Show Remaining Seats',
		name: 'isDisplaySpots',
		description: 'Whether the booking page shows how many seats are left',
		type: 'boolean',
		default: false,
		displayOptions: { show: { ...show(['create']), eventKind: ['group', 'group_event'] } },
		routing: body('is_display_spots'),
	},
	{
		displayName: 'Status',
		name: 'eventStatus',
		description: 'Whether people can book the event type',
		type: 'options',
		options: [
			{ name: 'Active', value: 'active', description: 'Open for bookings' },
			{ name: 'Draft', value: 'draft', description: 'Saved, but not bookable' },
		],
		default: 'active',
		displayOptions: { show: show([...withLocation, 'changeStatus']) },
		routing: body('status'),
	},
	...optionalFields(
		{ displayName: 'Additional Fields', name: 'additionalFields', show: show(withLocation) },
		[
			{
				displayName: 'Description',
				name: 'eventDescription',
				description: 'Shown on the booking page. On Update, leaving it empty clears it.',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				displayOptions: { show: show(withLocation) },
				routing: body('description'),
			},
		],
	),
	{
		displayName: 'Location',
		name: 'locationType',
		description: 'Where the meetings take place',
		type: 'options',
		options: LOCATION_OPTIONS,
		default: 'online_meeting',
		displayOptions: { show: show(withLocation) },
	},
	forVersion(
		{
			displayName: 'Location Title',
			name: 'locationTitle',
			description:
				"The name of the location shown to attendees, e.g. Zoom or Head Office. FluentBooking requires it for a 'Custom' location on Create and an 'In Person (Organizer Address)' location on Update.",
			type: 'string',
			default: '',
			displayOptions: { show: show(withLocation) },
		},
		[1],
	),
	// FluentBooking requires a title for a 'Custom' location on Create and an
	// 'In Person (Organizer Address)' location on Update (2.6.0 validation rules).
	...(
		[
			['create', 'custom'],
			['update', 'in_person_organizer'],
		] as const
	).map(
		([operation, locationType]): INodeProperties => ({
			displayName: 'Location Title',
			name: 'locationTitle',
			description: 'The name of the location shown to attendees, e.g. Head Office',
			type: 'string',
			default: '',
			required: true,
			displayOptions: {
				show: { ...show([operation]), locationType: [locationType], '@version': [2] },
			},
		}),
	),
	{
		displayName: 'Meeting Link',
		name: 'meetingLink',
		description: 'The video call address attendees get',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://meet.example.com/your-room',
		displayOptions: { show: { ...show(withLocation), locationType: ['online_meeting'] } },
	},
	{
		displayName: 'Location Details',
		name: 'locationDetails',
		description: 'The address, or the details of a custom location',
		type: 'string',
		typeOptions: { rows: 2 },
		default: '',
		displayOptions: {
			show: { ...show(withLocation), locationType: ['custom', 'in_person_organizer'] },
		},
	},
	{
		displayName: 'Host Phone Number',
		name: 'hostPhoneNumber',
		description: 'The number attendees call',
		type: 'string',
		default: '',
		placeholder: 'e.g. +15555550123',
		displayOptions: { show: { ...show(withLocation), locationType: ['phone_organizer'] } },
	},

	// Clone
	{
		displayName: 'Additional Fields',
		name: 'cloneFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['clone']) },
		options: [
			{
				displayName: 'Target Calendar ID',
				name: 'newCalendarId',
				description: 'Copy into this calendar instead of the same one',
				type: 'number',
				default: 0,
				routing: body('new_calendar_id'),
			},
		],
	},

	// Set Availability
	{
		displayName: 'Availability',
		name: 'availabilityType',
		description: 'Where the bookable hours come from',
		type: 'options',
		options: [
			{
				name: 'Availability Schedule',
				value: 'existing_schedule',
				description: "Use one of the host's saved availability schedules",
			},
			{
				name: 'Custom Hours',
				value: 'custom',
				description: "Weekly hours for this event type only, in the calendar's time zone",
			},
		],
		default: 'existing_schedule',
		displayOptions: { show: show(['setAvailability']) },
		routing: body('availability_type'),
	},
	{
		...scheduleLocator,
		displayOptions: {
			show: { ...show(['setAvailability']), availabilityType: ['existing_schedule'] },
		},
		routing: { send: { preSend: [parameterToBody('scheduleId', 'availability_id')] } },
	},
	{
		displayName: 'Available Days',
		name: 'days',
		description:
			"Days of the week the event type takes bookings, between 'Start Time' and 'End Time'",
		type: 'multiOptions',
		options: WEEKDAY_OPTIONS,
		default: ['mon', 'tue', 'wed', 'thu', 'fri'],
		displayOptions: { show: { ...show(['setAvailability']), availabilityType: ['custom'] } },
		routing: { send: { preSend: [weeklyHoursToBody('weekly_schedules')] } },
	},
	{
		displayName: 'Start Time',
		name: 'startTime',
		description: 'When bookable hours start on each available day, in 24-hour HH:MM',
		type: 'string',
		default: '09:00',
		placeholder: 'e.g. 09:00',
		displayOptions: { show: { ...show(['setAvailability']), availabilityType: ['custom'] } },
	},
	{
		displayName: 'End Time',
		name: 'endTime',
		description: 'When bookable hours end on each available day, in 24-hour HH:MM',
		type: 'string',
		default: '17:00',
		placeholder: 'e.g. 17:00',
		displayOptions: { show: { ...show(['setAvailability']), availabilityType: ['custom'] } },
	},
	{
		displayName: 'Booking Window (Days)',
		name: 'rangeDays',
		description: 'How many days ahead people can book',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 60,
		displayOptions: { show: show(['setAvailability']) },
		routing: body('range_days'),
	},

	// Get Available Times
	...optionalFields(
		{
			displayName: 'Options',
			name: 'options',
			show: show(['getAvailableTimes', 'getBookingPage']),
		},
		[
			{
				displayName: 'Time Zone',
				name: 'timesTimezone',
				description: 'The IANA time zone the times are listed in',
				type: 'string',
				default: 'UTC',
				placeholder: 'e.g. America/New_York',
				displayOptions: { show: show(['getAvailableTimes', 'getBookingPage']) },
				routing: { send: { type: 'query', property: 'timezone' } },
			},
			{
				displayName: 'From',
				name: 'startDate',
				description:
					'List times from this date to the end of its month, in the time zone above. Leave empty for now.',
				type: 'string',
				default: '',
				placeholder: 'e.g. 2026-12-14',
				displayOptions: { show: show(['getAvailableTimes', 'getBookingPage']) },
				routing: {
					send: {
						type: 'query',
						property: 'start_date',
						value:
							'={{ $value ? (String($value).length === 10 ? $value + " 00:00:00" : $value) : undefined }}',
					},
				},
			},
		],
	),

	...eventTypeProFields,

	...outputFields(
		show(['clone', 'create', 'get', 'getAll', 'getById', 'setAvailability', 'setLimits', 'update']),
		'id',
		EVENT_ALL_FIELDS,
	),
];
