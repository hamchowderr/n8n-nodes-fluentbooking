import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
	PostReceiveAction,
	PreSendAction,
} from 'n8n-workflow';
import {
	anyEventLocator,
	BOOKING_PERIOD_OPTIONS,
	BOOKING_STATUS_OPTIONS,
	bookingLocator,
} from '../../shared/descriptions';
import { eventTimeToBody, flattenSlots } from '../../shared/fluentbooking';
import { fluentApiRequest } from '../../shared/transport';
import {
	addToBody,
	forVersion,
	getManyFields,
	operationRouting,
	outputFields,
	optionalFields,
	versionedParameter,
} from '../../shared/routing';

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
const show = (operation: string[], extra: IDataObject = {}) => ({
	resource: [resource],
	operation,
	...extra,
});

/**
 * preSend for Get My Bookings from version 2. The route has no pages, only
 * `per_page`, and answers with the `total`, so 'Return All' reads the total
 * first and then asks for that many. `calendar_ids` must be sent: without
 * "all" in it the route returns nothing.
 */
const myBookingsQuery: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions,
) {
	if (this.getNode().typeVersion < 2) return requestOptions;
	const filters = this.getNodeParameter('myBookingFilters', {}) as IDataObject;
	const calendarIds = String(filters.calendarIds ?? '')
		.split(',')
		.map((id) => id.trim())
		.filter((id) => id);
	const qs: IDataObject = {
		...requestOptions.qs,
		calendar_ids: calendarIds.length ? calendarIds : ['all'],
		...(filters.period ? { period: filters.period } : {}),
	};
	if (this.getNodeParameter('returnAll', false)) {
		const first = (await fluentApiRequest.call(this, 'GET', '/bookings', {
			...qs,
			per_page: 1,
		})) as IDataObject;
		qs.per_page = Math.max(Number(first.total) || 0, 1);
	} else {
		qs.per_page = this.getNodeParameter('limit', 50);
	}
	return { ...requestOptions, qs };
};
const body = (property: string) => ({ send: { type: 'body' as const, property } });
const query = (property: string) => ({
	send: { type: 'query' as const, property, value: '={{ $value || undefined }}' },
});

/**
 * postReceive: one item per time a booking can move to. The reschedule route
 * doesn't echo the time zone, so it comes from the 'Time Zone' parameter.
 */
const toRescheduleTimeItems: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const response = items[0]?.json ?? {};
	const timeZone =
		response.timezone ?? versionedParameter.call(this, 'timesTimezone', 'options', 'UTC');
	return flattenSlots(response.available_slots, timeZone).map((json) => ({
		json: json as IDataObject,
	}));
};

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
			description:
				'Permanently remove a booking, without notifying anyone. Cancel it to notify the attendee.',
			routing: operationRouting({
				method: 'DELETE',
				path: '/schedules/{bookingId}',
				deleted: true,
			}),
		},
		{
			name: 'Export',
			value: 'export',
			action: 'Export bookings',
			description:
				"Return bookings as export rows (up to 2,000), filtered like 'Get Many'. One item per booking.",
			routing: operationRouting({
				method: 'GET',
				path: '/schedules/export',
				rootProperty: 'bookings',
			}),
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
			description:
				"List a booking's activity log, newest first: emails sent, status changes and more",
			routing: operationRouting({
				method: 'GET',
				path: '/schedules/{bookingId}/activities',
				rootProperty: 'activities',
			}),
		},
		{
			name: 'Get Attendee From CRM Contact',
			value: 'getCrmPrefill',
			action: 'Get booking attendee from CRM contact',
			description:
				"Retrieve a FluentCRM contact's name, email and phone, ready for 'Create'. Needs FluentCRM.",
			routing: operationRouting({
				method: 'GET',
				path: '/schedules/crm-contact-prefill',
				rootProperty: 'prefill',
			}),
		},
		{
			name: 'Get CRM Contact',
			value: 'getCrmContact',
			action: 'Get booking CRM contact',
			description:
				"Retrieve the FluentCRM contact of a booking's attendee, with their tags and lists. Needs FluentCRM.",
			routing: operationRouting({ method: 'GET', path: '/schedules/{bookingId}/crm-contact' }),
		},
		{
			name: 'Get CRM Tags or Lists',
			value: 'getCrmOptions',
			action: 'Get CRM tags or lists for booking',
			description:
				"List the FluentCRM tags or lists that 'Update CRM Tags' and 'Update CRM Lists' can use. Needs FluentCRM.",
			routing: operationRouting({
				method: 'GET',
				path: '/schedules/{bookingId}/crm-options',
				rootProperty: 'options',
			}),
		},
		{
			name: 'Get Details',
			value: 'getDetails',
			action: 'Get booking details',
			description:
				"Retrieve a booking's activity log, payment order and the attendee's CRM and cart profiles",
			routing: operationRouting({ method: 'GET', path: '/schedules/{bookingId}/meta-info' }),
		},
		{
			name: 'Get Group Attendees',
			value: 'getGroupAttendees',
			action: 'Get group booking attendees',
			description:
				'List the attendees of a group booking (group event types need FluentBooking Pro to book)',
			routing: operationRouting({
				method: 'GET',
				path: '/schedules/group-bookings/{groupId}/attendees',
				rootProperty: 'attendees.data',
				simplifyFields: BOOKING_SIMPLE_FIELDS,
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
			name: 'Get My Bookings',
			value: 'getMine',
			action: 'Get my bookings',
			description:
				"List the bookings the credential's WordPress user made as an attendee, as the attendee portal shows them",
			routing: operationRouting({
				method: 'GET',
				path: '/bookings',
				rootProperty: 'bookings',
				preSend: [myBookingsQuery],
			}),
		},
		{
			name: 'Get Reschedule Times',
			value: 'getRescheduleTimes',
			action: 'Get reschedule times for booking',
			description:
				'List the times a booking can move to, from a start date to the end of that month. One item per time.',
			routing: operationRouting({
				method: 'GET',
				path: '/bookings/reschedule/{eventId}/{bookingId}/slots',
				postReceive: [toRescheduleTimeItems],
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
			name: 'Search CRM Contacts',
			value: 'searchCrmContacts',
			action: 'Search CRM contacts for booking',
			description:
				"Find FluentCRM contacts by name or email, for 'Get Attendee From CRM Contact'. Needs FluentCRM.",
			routing: operationRouting({
				method: 'GET',
				path: '/schedules/crm-contact-search',
				rootProperty: 'contacts',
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
		{
			name: 'Update CRM Lists',
			value: 'updateCrmLists',
			action: 'Update booking CRM lists',
			description:
				"Set the FluentCRM lists of a booking's attendee: lists left out are removed. Needs FluentCRM.",
			routing: operationRouting({
				method: 'POST',
				path: '/schedules/{bookingId}/crm-contact/lists',
			}),
		},
		{
			name: 'Update CRM Tags',
			value: 'updateCrmTags',
			action: 'Update booking CRM tags',
			description:
				"Set the FluentCRM tags of a booking's attendee: tags left out are removed. Needs FluentCRM.",
			routing: operationRouting({
				method: 'POST',
				path: '/schedules/{bookingId}/crm-contact/tags',
			}),
		},
		{
			name: 'Update Transaction',
			value: 'updateTransaction',
			action: 'Update booking transaction',
			description:
				"Requires FluentBooking Pro. Set a payment transaction's status, charge ID and notes. Fields left empty are cleared.",
			routing: operationRouting({
				method: 'PUT',
				path: '/schedules/{bookingId}/transactions/{transactionId}',
				pro: true,
				rootProperty: 'transaction',
			}),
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
				'getCrmContact',
				'getCrmOptions',
				'getDetails',
				'getRescheduleTimes',
				'reschedule',
				'sendConfirmation',
				'update',
				'updateCrmLists',
				'updateCrmTags',
				'updateTransaction',
			]),
		},
	},
	{
		...anyEventLocator,
		description:
			"The event type, by its numeric ID. For Reschedule, it must be the booking's own event type (its 'Event ID').",
		displayOptions: { show: show(['create', 'getRescheduleTimes', 'reschedule']) },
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
	...optionalFields(
		{ displayName: 'Filters', name: 'filters', show: show(['export', 'getAll']) },
		[
			{
				displayName: 'Period',
				name: 'period',
				description: 'Which bookings to list, as the tabs of the bookings screen',
				type: 'options',
				options: BOOKING_PERIOD_OPTIONS,
				default: 'upcoming',
				displayOptions: { show: show(['export', 'getAll']) },
				routing: { send: { type: 'query', property: 'filters[period]' } },
			},
		],
		{
			displayName: 'Filters',
			name: 'filters',
			type: 'collection',
			placeholder: 'Add Filter',
			default: {},
			displayOptions: { show: show(['export', 'getAll']) },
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
					description: 'Only bookings whose attendee name or email contains this text',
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
					description:
						"Only bookings starting on or before this UTC time. Needs 'Starts After' too.",
					type: 'string',
					placeholder: 'e.g. 2026-12-31 23:59:59',
					default: '',
					routing: query('filters[range][end_date]'),
				},
			],
		},
	),

	// Get Reschedule Times
	...optionalFields(
		{ displayName: 'Options', name: 'options', show: show(['getRescheduleTimes']) },
		[
			{
				displayName: 'Time Zone',
				name: 'timesTimezone',
				description: 'The IANA time zone the times are listed in',
				type: 'string',
				default: 'UTC',
				placeholder: 'e.g. America/New_York',
				displayOptions: { show: show(['getRescheduleTimes']) },
				routing: { send: { type: 'query', property: 'timezone' } },
			},
			{
				displayName: 'Start Date',
				name: 'startDate',
				description:
					'List times from this date (YYYY-MM-DD) to the end of its month. Empty means today.',
				type: 'string',
				default: '',
				placeholder: 'e.g. 2026-12-14',
				displayOptions: { show: show(['getRescheduleTimes']) },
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

	// Get Group Attendees
	{
		displayName: 'Group ID',
		name: 'groupId',
		description: "The group booking's ID, which each of its bookings holds in 'group_id'",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['getGroupAttendees']) },
	},
	...optionalFields(
		{ displayName: 'Filters', name: 'attendeeFilters', show: show(['getGroupAttendees']) },
		[
			{
				displayName: 'Search',
				name: 'attendeeSearch',
				description: 'Only attendees whose name or email contains this text',
				type: 'string',
				default: '',
				displayOptions: { show: show(['getGroupAttendees']) },
				routing: query('search'),
			},
		],
	),
	...getManyFields(show(['getGroupAttendees'])),

	// Get My Bookings
	forVersion(
		{
			displayName: 'Period',
			name: 'myPeriod',
			description: 'Which of your bookings to list',
			type: 'options',
			options: BOOKING_PERIOD_OPTIONS,
			default: 'all',
			displayOptions: { show: show(['getMine']) },
			routing: { send: { type: 'query', property: 'period' } },
		},
		[1],
	),
	forVersion(
		{
			displayName: 'Limit',
			name: 'limit',
			description: 'Max number of results to return',
			type: 'number',
			typeOptions: { minValue: 1 },
			default: 50,
			displayOptions: { show: show(['getMine']) },
			routing: { send: { type: 'query', property: 'per_page' } },
		},
		[1],
	),
	forVersion(
		{
			displayName: 'Calendar IDs',
			name: 'myCalendarIds',
			description:
				'Only bookings on these calendars, separated by commas. Empty means every calendar.',
			type: 'string',
			default: '',
			placeholder: 'e.g. 1, 2',
			displayOptions: { show: show(['getMine']) },
			routing: {
				send: {
					type: 'query',
					property: 'calendar_ids',
					value:
						'={{ String($value).trim() ? String($value).split(",").map(s => s.trim()).filter(s => s) : ["all"] }}',
				},
			},
		},
		[1],
	),
	...getManyFields(show(['getMine'], { '@version': [2] }), { paginated: false }),
	{
		displayName: 'Filters',
		name: 'myBookingFilters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: show(['getMine'], { '@version': [2] }) },
		options: [
			{
				displayName: 'Calendar IDs',
				name: 'calendarIds',
				description: 'Only bookings on these calendars, separated by commas',
				type: 'string',
				default: '',
				placeholder: 'e.g. 1, 2',
			},
			{
				displayName: 'Period',
				name: 'period',
				description: 'Which of your bookings to list. Without it, every period.',
				type: 'options',
				options: BOOKING_PERIOD_OPTIONS,
				default: 'all',
			},
		],
	},

	// CRM
	{
		displayName: 'CRM Contact ID',
		name: 'crmContactId',
		description: 'The FluentCRM contact ID',
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['getCrmPrefill']) },
		routing: { send: { type: 'query', property: 'contact_id' } },
	},
	...optionalFields(
		{
			displayName: 'Filters',
			name: 'crmFilters',
			show: show(['getCrmOptions', 'searchCrmContacts']),
		},
		[
			{
				displayName: 'Search',
				name: 'crmSearch',
				description: 'Text to find in the name or email; empty lists the first matches',
				type: 'string',
				default: '',
				displayOptions: { show: show(['getCrmOptions', 'searchCrmContacts']) },
				routing: query('search'),
			},
		],
	),
	{
		displayName: 'Type',
		name: 'crmOptionType',
		type: 'options',
		options: [
			{ name: 'Lists', value: 'lists' },
			{ name: 'Tags', value: 'tags' },
		],
		default: 'tags',
		displayOptions: { show: show(['getCrmOptions']) },
		routing: { send: { type: 'query', property: 'type' } },
	},
	{
		displayName: 'Tag IDs',
		name: 'crmTagIds',
		description:
			'Every FluentCRM tag ID the attendee should have, separated by commas. Empty removes all.',
		type: 'string',
		default: '',
		placeholder: 'e.g. 15, 18',
		displayOptions: { show: show(['updateCrmTags']) },
		routing: {
			send: {
				type: 'body',
				property: 'tag_ids',
				value: '={{ String($value).split(",").map(s => Number(s.trim())).filter(n => n) }}',
			},
		},
	},
	{
		displayName: 'List IDs',
		name: 'crmListIds',
		description:
			'Every FluentCRM list ID the attendee should be on, separated by commas. Empty removes all.',
		type: 'string',
		default: '',
		placeholder: 'e.g. 6, 7',
		displayOptions: { show: show(['updateCrmLists']) },
		routing: {
			send: {
				type: 'body',
				property: 'list_ids',
				value: '={{ String($value).split(",").map(s => Number(s.trim())).filter(n => n) }}',
			},
		},
	},

	...outputFields(show(['create', 'get', 'getAll', 'getGroupAttendees']), 'id', BOOKING_ALL_FIELDS),
	// Update Transaction
	{
		displayName: 'Transaction ID',
		name: 'transactionId',
		description: "The payment transaction's ID, from the booking's payment order in 'Get Details'",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['updateTransaction']) },
	},
	{
		displayName: 'Payment Status',
		name: 'transactionStatus',
		type: 'options',
		options: [
			{ name: 'Failed', value: 'failed' },
			{ name: 'Paid', value: 'paid' },
			{ name: 'Pending', value: 'pending' },
			{ name: 'Refunded', value: 'refunded' },
		],
		default: 'paid',
		description: "The status to set. A change runs FluentBooking's payment status actions.",
		displayOptions: { show: show(['updateTransaction']) },
		routing: body('status'),
	},
	{
		displayName: 'Charge ID',
		name: 'vendorChargeId',
		description:
			"The payment provider's charge or payment ID. Empty clears it, so copy the current value from 'Get Details' to keep it.",
		type: 'string',
		default: '',
		displayOptions: { show: show(['updateTransaction']) },
		routing: body('vendor_charge_id'),
	},
	{
		displayName: 'Transaction Notes',
		name: 'transactionMeta',
		description:
			'Notes kept on the transaction. FluentBooking replaces them all, so any left out are cleared.',
		type: 'collection',
		placeholder: 'Add Note',
		default: {},
		displayOptions: { show: show(['updateTransaction']) },
		options: [
			{
				displayName: 'Billing Address',
				name: 'billing_address',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Payment Note',
				name: 'payment_note',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Shipping Address',
				name: 'shipping_address',
				type: 'string',
				default: '',
			},
		],
		routing: body('meta'),
	},
];
