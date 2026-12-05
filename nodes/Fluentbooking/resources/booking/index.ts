import type { INodeProperties } from 'n8n-workflow';
import {
	anyEventLocator,
	BOOKING_PERIOD_OPTIONS,
	BOOKING_STATUS_OPTIONS,
	bookingLocator,
} from '../../shared/descriptions';
import { eventTimeToBody } from '../../shared/fluentbooking';
import { addToBody, getManyFields, operationRouting, outputFields } from '../../shared/routing';

/** Fields kept by 'Simplified' for a booking. Times are UTC. */
const BOOKING_SIMPLE_FIELDS = [
	'id',
	'event_id',
	'status',
	'start_time',
	'end_time',
	'person_time_zone',
	'first_name',
	'last_name',
	'email',
	'title',
];

/** Every field a booking has (free 2.6.0, live on nodes-lab, 2026-12-05), for 'Selected Fields'. */
const BOOKING_ALL_FIELDS = [
	'additional_guests',
	'author',
	'booking_status_text',
	'booking_type',
	'browser',
	'calendar',
	'calendar_event',
	'calendar_id',
	'cancelled_by',
	'country',
	'created_at',
	'custom_form_data',
	'details',
	'device',
	'email',
	'end_time',
	'event_id',
	'event_type',
	'fcrm_id',
	'first_name',
	'group_id',
	'happening_status',
	'hash',
	'host_user_id',
	'id',
	'internal_note',
	'ip_address',
	'last_name',
	'location',
	'location_details',
	'message',
	'other_info',
	'parent_id',
	'payment_method',
	'payment_status',
	'person_contact_id',
	'person_time_zone',
	'person_user_id',
	'phone',
	'reschedule_url',
	'slot_minutes',
	'source',
	'source_id',
	'source_url',
	'start_time',
	'status',
	'title',
	'updated_at',
	'utm_campaign',
	'utm_content',
	'utm_medium',
	'utm_source',
	'utm_term',
];

const resource = 'booking';
const show = (operation: string[]) => ({ resource: [resource], operation });
const body = (property: string) => ({ send: { type: 'body' as const, property } });
const query = (property: string) => ({
	send: { type: 'query' as const, property, value: '={{ $value || undefined }}' },
});

export const bookingOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [
		{
			name: 'Change Status',
			value: 'changeStatus',
			action: 'Change booking status',
			description:
				'Confirm, cancel, reject, complete or mark a booking as a no-show. FluentBooking sends its usual emails.',
			routing: operationRouting({
				method: 'PUT',
				path: '/schedules/{bookingId}',
				preSend: [addToBody({ column: 'status' })],
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create booking',
			description:
				'Book a time on an event type for an attendee. The time must be free unless availability is ignored.',
			routing: operationRouting({
				method: 'POST',
				path: '/bookings/create/{eventId}',
				rootProperty: 'booking',
				simplifyFields: BOOKING_SIMPLE_FIELDS,
				preSend: [eventTimeToBody],
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete booking',
			description: 'Permanently remove a booking, without notifying anyone. Cancel it to notify the attendee.',
			routing: operationRouting({ method: 'DELETE', path: '/schedules/{bookingId}', deleted: true }),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get booking',
			description: 'Retrieve a booking with its event type',
			routing: operationRouting({
				method: 'GET',
				path: '/schedules/{bookingId}',
				rootProperty: 'schedule',
				simplifyFields: BOOKING_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Activities',
			value: 'getActivities',
			action: 'Get booking activities',
			description: "List a booking's activity log, newest first: emails sent, status changes and more",
			routing: operationRouting({
				method: 'GET',
				path: '/schedules/{bookingId}/activities',
				rootProperty: 'activities',
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many bookings',
			description: 'List bookings, filtered like the tabs of the FluentBooking bookings screen',
			routing: operationRouting({
				method: 'GET',
				path: '/schedules',
				rootProperty: 'schedules.data',
				simplifyFields: BOOKING_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Reschedule',
			value: 'reschedule',
			action: 'Reschedule booking',
			description:
				'Move a booking to a new time on the same event type. The attendee is emailed the new time.',
			routing: operationRouting({
				method: 'POST',
				path: '/bookings/reschedule/{eventId}/{bookingId}',
				preSend: [eventTimeToBody],
			}),
		},
		{
			name: 'Send Confirmation Email',
			value: 'sendConfirmation',
			action: 'Send booking confirmation email',
			description: "Send the booking's confirmation email again, to the attendee or the host",
			routing: operationRouting({
				method: 'POST',
				path: '/schedules/{bookingId}/send-confirmation-email',
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update booking',
			description:
				"Change one field of a booking: the attendee's name, email or phone, the internal note or the payment status",
			routing: operationRouting({ method: 'PUT', path: '/schedules/{bookingId}' }),
		},
	],
	default: 'getAll',
};

export const bookingFields: INodeProperties[] = [
	{
		...bookingLocator,
		displayOptions: {
			show: show([
				'changeStatus',
				'delete',
				'get',
				'getActivities',
				'reschedule',
				'sendConfirmation',
				'update',
			]),
		},
	},
	{
		...anyEventLocator,
		description:
			"The event type, by its numeric ID. For Reschedule, it must be the booking's own event type (its 'Event ID').",
		displayOptions: { show: show(['create', 'reschedule']) },
	},

	// Create
	{
		displayName: 'Attendee Name',
		name: 'attendeeName',
		description: "The attendee's full name",
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. Ada Lovelace',
		displayOptions: { show: show(['create']) },
		routing: body('name'),
	},
	{
		displayName: 'Attendee Email',
		name: 'attendeeEmail',
		description: "The attendee's email address. FluentBooking sends the confirmation there.",
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. ada@example.com',
		displayOptions: { show: show(['create']) },
		routing: body('email'),
	},

	// Create and Reschedule
	{
		displayName: 'Start Time',
		name: 'eventTime',
		description:
			"When the meeting starts. A time without an offset is read in 'Time Zone'; one with an offset or Z is converted to it. Use Get Available Times on the event type to find free times.",
		type: 'dateTime',
		default: '',
		required: true,
		displayOptions: { show: show(['create', 'reschedule']) },
	},
	{
		displayName: 'Time Zone',
		name: 'timezone',
		description: "The attendee's IANA time zone. Emails to the attendee show times in it.",
		type: 'string',
		default: 'UTC',
		required: true,
		placeholder: 'e.g. America/New_York',
		displayOptions: { show: show(['create', 'reschedule']) },
	},
	{
		displayName: 'Additional Fields',
		name: 'createFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['create']) },
		options: [
			{
				displayName: 'Additional Guests',
				name: 'guests',
				description: 'Email addresses of other people to invite, separated by commas',
				type: 'string',
				default: '',
				placeholder: 'e.g. grace@example.com, alan@example.com',
				routing: {
					send: {
						type: 'body',
						property: 'guests',
						value: '={{ String($value).split(",").map(s => s.trim()).filter(s => s) }}',
					},
				},
			},
			{
				displayName: 'Attendee Location',
				name: 'locationDescription',
				description:
					"The attendee's phone number or address, for event types whose location asks the attendee for one",
				type: 'string',
				default: '',
				routing: body('location_description'),
			},
			{
				displayName: 'Ignore Availability',
				name: 'ignoreAvailability',
				description:
					'Whether to book the time even if it is outside the available hours or already taken',
				type: 'boolean',
				default: false,
				routing: body('ignore_availability'),
			},
			{
				displayName: 'Location Type',
				name: 'bookingLocationType',
				description:
					"Which of the event type's locations the attendee chose, e.g. online_meeting or phone_guest",
				type: 'string',
				default: '',
				placeholder: 'e.g. online_meeting',
				routing: body('location_type'),
			},
			{
				displayName: 'Message',
				name: 'message',
				description: 'Notes from the attendee, shown to the host',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				routing: body('message'),
			},
			{
				displayName: 'Phone Number',
				name: 'phoneNumber',
				description: "The attendee's phone number",
				type: 'string',
				default: '',
				placeholder: 'e.g. +15555550123',
				routing: body('phone_number'),
			},
			{
				displayName: 'Source URL',
				name: 'sourceUrl',
				description: 'The page the booking came from',
				type: 'string',
				default: '',
				routing: body('source_url'),
			},
		],
	},

	// Reschedule
	{
		displayName: 'Additional Fields',
		name: 'rescheduleFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['reschedule']) },
		options: [
			{
				displayName: 'Ignore Availability',
				name: 'ignoreAvailability',
				description:
					'Whether to move the booking even if the new time is outside the available hours or already taken',
				type: 'boolean',
				default: false,
				routing: body('ignore_availability'),
			},
			{
				displayName: 'Reason',
				name: 'reason',
				description: 'Why the booking moved, included in the email to the attendee',
				type: 'string',
				default: '',
				routing: body('reason'),
			},
		],
	},

	// Change Status
	{
		displayName: 'Status',
		name: 'bookingStatus',
		description: 'The new status. A cancelled or rejected booking can no longer be changed.',
		type: 'options',
		options: BOOKING_STATUS_OPTIONS,
		default: 'cancelled',
		displayOptions: { show: show(['changeStatus']) },
		routing: body('value'),
	},
	{
		displayName: 'Reason',
		name: 'cancelReason',
		description: 'Why the booking was cancelled, shown to the attendee',
		type: 'string',
		default: '',
		displayOptions: { show: { ...show(['changeStatus']), bookingStatus: ['cancelled'] } },
		routing: body('cancel_reason'),
	},
	{
		displayName: 'Reason',
		name: 'rejectReason',
		description: 'Why the booking was rejected, sent to the attendee',
		type: 'string',
		default: '',
		displayOptions: { show: { ...show(['changeStatus']), bookingStatus: ['rejected'] } },
		routing: body('reject_reason'),
	},

	// Update
	{
		displayName: 'Field',
		name: 'column',
		description: 'The booking field to change. The API changes one field per call.',
		type: 'options',
		options: [
			{ name: 'Email', value: 'email' },
			{ name: 'First Name', value: 'first_name' },
			{ name: 'Internal Note', value: 'internal_note', description: 'A note only hosts see' },
			{ name: 'Last Name', value: 'last_name' },
			{ name: 'Payment Status', value: 'payment_status', description: 'Pending or paid' },
			{ name: 'Phone', value: 'phone' },
		],
		default: 'internal_note',
		displayOptions: { show: show(['update']) },
		routing: body('column'),
	},
	{
		displayName: 'Value',
		name: 'value',
		description:
			"The new value. For 'Payment Status' use pending or paid. It must differ from the current value.",
		type: 'string',
		default: '',
		displayOptions: { show: show(['update']) },
		routing: body('value'),
	},

	// Send Confirmation Email
	{
		displayName: 'Send To',
		name: 'emailTo',
		description: 'Who gets the confirmation email',
		type: 'options',
		options: [
			{ name: 'Attendee', value: 'guest' },
			{ name: 'Host', value: 'host' },
		],
		default: 'guest',
		displayOptions: { show: show(['sendConfirmation']) },
		routing: body('email_to'),
	},

	// Get Many
	...getManyFields(show(['getAll'])),
	{
		displayName: 'Period',
		name: 'period',
		description: 'Which bookings to list, as the tabs of the bookings screen',
		type: 'options',
		options: BOOKING_PERIOD_OPTIONS,
		default: 'upcoming',
		displayOptions: { show: show(['getAll']) },
		routing: { send: { type: 'query', property: 'filters[period]' } },
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(['getAll']) },
		options: [
			{
				displayName: 'Calendar ID',
				name: 'calendarId',
				description: 'Only bookings on this calendar',
				type: 'number',
				default: 0,
				routing: query('filters[author]'),
			},
			{
				displayName: 'Email',
				name: 'email',
				description: 'Only bookings made with this attendee email address',
				type: 'string',
				placeholder: 'e.g. ada@example.com',
				default: '',
				routing: query('filters[email]'),
			},
			{
				displayName: 'Event Type ID',
				name: 'eventId',
				description: "Only bookings of this event type. Needs 'Calendar ID' too.",
				type: 'number',
				default: 0,
				routing: query('filters[event]'),
			},
			{
				displayName: 'Search',
				name: 'search',
				description: "Only bookings whose attendee name or email contains this text",
				type: 'string',
				default: '',
				routing: query('search'),
			},
			{
				displayName: 'Starts After',
				name: 'startDate',
				description:
					"Only bookings starting on or after this UTC time. Needs 'Starts Before' too.",
				type: 'string',
				placeholder: 'e.g. 2026-12-01 00:00:00',
				default: '',
				routing: query('filters[range][start_date]'),
			},
			{
				displayName: 'Starts Before',
				name: 'endDate',
				description: "Only bookings starting on or before this UTC time. Needs 'Starts After' too.",
				type: 'string',
				placeholder: 'e.g. 2026-12-31 23:59:59',
				default: '',
				routing: query('filters[range][end_date]'),
			},
		],
	},

	...outputFields(show(['create', 'get', 'getAll']), 'id', BOOKING_ALL_FIELDS),
];
