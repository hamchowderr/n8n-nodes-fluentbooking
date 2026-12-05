import type { INodeProperties } from 'n8n-workflow';
import { calendarLocator, LOCATION_OPTIONS, WEEKDAY_OPTIONS } from '../../shared/descriptions';
import { locationToBody, weeklyHoursToBody } from '../../shared/fluentbooking';
import { addToBody, getManyFields, operationRouting, outputFields } from '../../shared/routing';

/** Fields kept by 'Simplified' for a calendar. */
const CALENDAR_SIMPLE_FIELDS = [
	'id',
	'title',
	'slug',
	'type',
	'user_id',
	'author_timezone',
	'status',
	'description',
	'public_url',
	'created_at',
];

/** Every field a calendar has (free 2.6.0, live on nodes-lab, 2026-12-05), for 'Selected Fields'. */
const CALENDAR_ALL_FIELDS = [
	'account_id',
	'account_type',
	'author_profile',
	'author_timezone',
	'created_at',
	'description',
	'event_order',
	'event_type',
	'hash',
	'id',
	'max_book_per_slot',
	'media_id',
	'parent_id',
	'public_url',
	'settings',
	'slots',
	'slug',
	'status',
	'title',
	'type',
	'updated_at',
	'user',
	'user_id',
	'visibility',
];

const show = (operation: string[]) => ({ resource: ['calendar'], operation });

export const calendarOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['calendar'] } },
	options: [
		{
			name: 'Create',
			value: 'create',
			action: 'Create calendar',
			description:
				"Create a host's calendar together with its first event type. Each WordPress user can have one calendar.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars',
				preSend: [
					addToBody({
						calendar: {
							type: 'simple',
							slot: {
								event_type: 'single',
								availability_type: 'existing_schedule',
								schedule_type: 'weekly_schedules',
							},
						},
					}),
					weeklyHoursToBody('calendar.slot.weekly_schedules'),
					locationToBody('calendar.slot.location_settings'),
				],
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete calendar',
			description: 'Permanently remove a calendar and its event types',
			routing: operationRouting({ method: 'DELETE', path: '/calendars/{calendarId}', deleted: true }),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get calendar',
			description: 'Retrieve a calendar with its event types',
			routing: operationRouting({
				method: 'GET',
				path: '/calendars/{calendarId}',
				rootProperty: 'calendar',
				simplifyFields: CALENDAR_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many calendars',
			description: 'List calendars, each with its event types',
			routing: operationRouting({
				method: 'GET',
				path: '/calendars',
				rootProperty: 'calendars.data',
				simplifyFields: CALENDAR_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update calendar',
			description:
				"Replace a calendar's description, shown on its booking page. The API changes nothing else.",
			routing: operationRouting({
				method: 'POST',
				path: '/calendars/{calendarId}',
				rootProperty: 'calendar',
				simplifyFields: CALENDAR_SIMPLE_FIELDS,
			}),
		},
	],
	default: 'getAll',
};

const body = (property: string) => ({ send: { type: 'body' as const, property } });

export const calendarFields: INodeProperties[] = [
	{ ...calendarLocator, displayOptions: { show: show(['delete', 'get', 'update']) } },

	// Create
	{
		displayName: 'Time Zone',
		name: 'authorTimezone',
		description:
			"The host's time zone, as an IANA name. The weekly hours below are in this time zone.",
		type: 'string',
		default: 'UTC',
		required: true,
		placeholder: 'e.g. America/New_York',
		displayOptions: { show: show(['create']) },
		routing: body('calendar.author_timezone'),
	},
	{
		displayName: 'First Event Title',
		name: 'firstEventTitle',
		description: 'Name of the first event type on the calendar, e.g. 30 Minute Meeting',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. 30 Minute Meeting',
		displayOptions: { show: show(['create']) },
		routing: body('calendar.slot.title'),
	},
	{
		displayName: 'Duration (Minutes)',
		name: 'firstEventDuration',
		description: 'How long each meeting lasts, at least 5 minutes',
		type: 'number',
		typeOptions: { minValue: 5 },
		default: 30,
		required: true,
		displayOptions: { show: show(['create']) },
		routing: body('calendar.slot.duration'),
	},
	{
		displayName: 'Status',
		name: 'status',
		description: 'Whether people can book the first event type right away',
		type: 'options',
		options: [
			{ name: 'Active', value: 'active', description: 'Open for bookings' },
			{ name: 'Draft', value: 'draft', description: 'Saved, but not bookable' },
		],
		default: 'active',
		displayOptions: { show: show(['create']) },
		routing: body('calendar.slot.status'),
	},
	{
		displayName: 'Available Days',
		name: 'days',
		description: "Days of the week the host takes bookings, between 'Start Time' and 'End Time'",
		type: 'multiOptions',
		options: WEEKDAY_OPTIONS,
		default: ['mon', 'tue', 'wed', 'thu', 'fri'],
		displayOptions: { show: show(['create']) },
	},
	{
		displayName: 'Start Time',
		name: 'startTime',
		description: 'When bookable hours start on each available day, in 24-hour HH:MM',
		type: 'string',
		default: '09:00',
		placeholder: 'e.g. 09:00',
		displayOptions: { show: show(['create']) },
	},
	{
		displayName: 'End Time',
		name: 'endTime',
		description: 'When bookable hours end on each available day, in 24-hour HH:MM',
		type: 'string',
		default: '17:00',
		placeholder: 'e.g. 17:00',
		displayOptions: { show: show(['create']) },
	},
	{
		displayName: 'Location',
		name: 'locationType',
		description: 'Where the meetings of the first event type take place',
		type: 'options',
		options: LOCATION_OPTIONS,
		default: 'online_meeting',
		displayOptions: { show: show(['create']) },
	},
	{
		displayName: 'Location Title',
		name: 'locationTitle',
		description: 'The name of the location shown to attendees, e.g. Zoom or Head Office',
		type: 'string',
		default: '',
		displayOptions: { show: show(['create']) },
	},
	{
		displayName: 'Meeting Link',
		name: 'meetingLink',
		description: 'The video call address attendees get',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://meet.example.com/your-room',
		displayOptions: { show: { ...show(['create']), locationType: ['online_meeting'] } },
	},
	{
		displayName: 'Location Details',
		name: 'locationDetails',
		description: 'The address, or the details of a custom location',
		type: 'string',
		typeOptions: { rows: 2 },
		default: '',
		displayOptions: {
			show: { ...show(['create']), locationType: ['custom', 'in_person_organizer'] },
		},
	},
	{
		displayName: 'Host Phone Number',
		name: 'hostPhoneNumber',
		description: 'The number attendees call',
		type: 'string',
		default: '',
		placeholder: 'e.g. +15555550123',
		displayOptions: { show: { ...show(['create']), locationType: ['phone_organizer'] } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['create']) },
		options: [
			{
				displayName: 'Event Description',
				name: 'eventDescription',
				description: 'Description of the first event type, shown on its booking page',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				routing: body('calendar.slot.description'),
			},
			{
				displayName: 'Host User ID',
				name: 'userId',
				description:
					'The WordPress user ID of the host who owns the calendar. Leave empty for the user in the credential.',
				type: 'number',
				default: 0,
				routing: body('calendar.user_id'),
			},
		],
	},

	// Update
	{
		displayName: 'Description',
		name: 'description',
		description: "The calendar's description. Leaving it empty clears it.",
		type: 'string',
		typeOptions: { rows: 3 },
		default: '',
		displayOptions: { show: show(['update']) },
		routing: body('description'),
	},

	// Get Many
	...getManyFields(show(['getAll'])),
	{
		displayName: 'Search',
		name: 'search',
		description: "Only calendars whose name, or one of whose event types' title, contains this text",
		type: 'string',
		default: '',
		displayOptions: { show: show(['getAll']) },
		routing: { send: { type: 'query', property: 'query[search]', value: '={{ $value || undefined }}' } },
	},

	...outputFields(show(['get', 'getAll', 'update']), 'id', CALENDAR_ALL_FIELDS),
];
