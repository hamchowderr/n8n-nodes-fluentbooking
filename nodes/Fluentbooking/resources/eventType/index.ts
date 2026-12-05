import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
	PostReceiveAction,
} from 'n8n-workflow';
import {
	calendarLocator,
	eventLocator,
	LOCATION_OPTIONS,
	scheduleLocator,
	WEEKDAY_OPTIONS,
} from '../../shared/descriptions';
import { flattenSlots, locationToBody, weeklyHoursToBody } from '../../shared/fluentbooking';
import { addToBody, operationRouting, outputFields, parameterToBody } from '../../shared/routing';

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

export const eventTypeOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [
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
			name: 'Create',
			value: 'create',
			action: 'Create event type',
			description:
				"Add a one-on-one event type to a calendar. It uses the host's default availability schedule.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}/events',
				rootProperty: 'slot',
				simplifyFields: EVENT_SIMPLE_FIELDS,
				preSend: [
					addToBody({
						event_type: 'single',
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
	],
	default: 'getAll',
};

const withLocation = ['create', 'update'];

export const eventTypeFields: INodeProperties[] = [
	{
		...calendarLocator,
		displayOptions: {
			show: show(['clone', 'create', 'delete', 'get', 'getAll', 'setAvailability', 'update']),
		},
	},
	{
		...eventLocator,
		displayOptions: {
			show: show(['clone', 'delete', 'get', 'getAvailableTimes', 'setAvailability', 'update']),
		},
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
		displayName: 'Status',
		name: 'eventStatus',
		description: 'Whether people can book the event type',
		type: 'options',
		options: [
			{ name: 'Active', value: 'active', description: 'Open for bookings' },
			{ name: 'Draft', value: 'draft', description: 'Saved, but not bookable' },
		],
		default: 'active',
		displayOptions: { show: show(withLocation) },
		routing: body('status'),
	},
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
	{
		displayName: 'Location',
		name: 'locationType',
		description: 'Where the meetings take place',
		type: 'options',
		options: LOCATION_OPTIONS,
		default: 'online_meeting',
		displayOptions: { show: show(withLocation) },
	},
	{
		displayName: 'Location Title',
		name: 'locationTitle',
		description:
			"The name of the location shown to attendees, e.g. Zoom or Head Office. FluentBooking requires it for a 'Custom' location on Create and an 'In Person (Organizer Address)' location on Update.",
		type: 'string',
		default: '',
		displayOptions: { show: show(withLocation) },
	},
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
	{
		displayName: 'Time Zone',
		name: 'timesTimezone',
		description: 'The IANA time zone the times are listed in',
		type: 'string',
		default: 'UTC',
		placeholder: 'e.g. America/New_York',
		displayOptions: { show: show(['getAvailableTimes']) },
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
		displayOptions: { show: show(['getAvailableTimes']) },
		routing: {
			send: {
				type: 'query',
				property: 'start_date',
				value:
					'={{ $value ? (String($value).length === 10 ? $value + " 00:00:00" : $value) : undefined }}',
			},
		},
	},

	...outputFields(
		show(['clone', 'create', 'get', 'getAll', 'setAvailability', 'update']),
		'id',
		EVENT_ALL_FIELDS,
	),
];
