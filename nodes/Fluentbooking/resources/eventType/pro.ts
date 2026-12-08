import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
	PostReceiveAction,
} from 'n8n-workflow';
import { flattenSlots } from '../../shared/fluentbooking';
import { optionalFields } from '../../shared/routing';

/**
 * Event type operations that FluentBooking Pro adds: hosts, advanced and
 * recurring settings, one-off event times, payment settings and SMS
 * notifications. Webhook feeds are their own resource (Event Type Webhook).
 */

const resource = 'eventType';
const show = (operation: string[]) => ({ resource: [resource], operation });

/** postReceive: one item per offered time of a one-off event, in the host's time zone. */
export const toOneOffTimeItems: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const response = items[0]?.json ?? {};
	return flattenSlots(response.available_slots, undefined).map((json) => ({
		json: json as IDataObject,
	}));
};

/** postReceive: the SMS list, unless smart codes were asked for (then one item with both). */
export const unwrapSmsUnlessSmartCodes: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const response = items[0]?.json ?? {};
	if (response.smart_codes !== undefined) return items;
	const notifications = response.notifications;
	// With no SMS notifications saved, FluentBooking answers { notifications: "" }
	if (typeof notifications !== 'object' || notifications === null) return [{ json: {} }];
	return [{ json: notifications as IDataObject }];
};

/** Pro operations that work on one event type of one calendar. */
export const eventTypeProOperations = [
	'copySmsNotifications',
	'getOneOffTimes',
	'getSmsNotifications',
	'setAdvancedSettings',
	'setHosts',
	'setOneOffTimes',
	'setRecurrence',
	'updatePaymentSettings',
	'updateSmsNotifications',
];

export const eventTypeProFields: INodeProperties[] = [
	{
		displayName: 'Advanced Settings',
		name: 'advancedSettings',
		description:
			"All advanced settings as JSON: the event type's 'slug' (required) plus 'booking_title', 'submit_button_text', 'custom_redirect', 'requires_confirmation', 'multiple_booking', 'can_not_cancel' and 'can_not_reschedule' as 'Get' returns them under 'settings'. Settings left out are reset.",
		type: 'json',
		default: '{\n  "slug": ""\n}',
		required: true,
		displayOptions: { show: show(['setAdvancedSettings']) },
	},

	// Set Hosts
	{
		displayName: 'Host User IDs',
		name: 'teamMembers',
		description:
			"WordPress user IDs of the hosts, separated by commas. Each must have a host calendar or FluentBooking access ('Get Others' on Host lists them).",
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. 1, 12',
		displayOptions: { show: show(['setHosts']) },
		routing: {
			send: {
				type: 'body',
				property: 'team_members',
				value: '={{ String($value).split(",").map(s => Number(s.trim())).filter(n => n) }}',
			},
		},
	},
	...optionalFields({ displayName: 'Options', name: 'options', show: show(['setHosts']) }, [
		{
			displayName: 'Organizer User ID',
			name: 'organizerId',
			description:
				'The host who organizes the event type. Must be one of the hosts. 0 keeps the current one.',
			type: 'number',
			default: 0,
			displayOptions: { show: show(['setHosts']) },
			routing: {
				send: { type: 'body', property: 'organizer_id', value: '={{ $value || undefined }}' },
			},
		},
	]),

	// Set Recurrence
	{
		displayName: 'Repeat',
		name: 'recurringEnabled',
		description:
			'Whether one booking books a series of meetings. Turning it on turns off multiple bookings.',
		type: 'boolean',
		default: true,
		displayOptions: { show: show(['setRecurrence']) },
		routing: {
			send: {
				type: 'body',
				property: 'recurring_config.enabled',
				// FluentBooking validates this with 'in:true,false', which refuses JSON booleans
				value: '={{ $value ? "true" : "false" }}',
			},
		},
	},
	{
		displayName: 'Frequency',
		name: 'recurringFrequency',
		type: 'options',
		options: [
			{ name: 'Daily', value: 'daily' },
			{ name: 'Monthly', value: 'monthly' },
			{ name: 'Weekly', value: 'weekly' },
			{ name: 'Yearly', value: 'yearly' },
		],
		default: 'weekly',
		description: 'How often the meeting repeats',
		displayOptions: { show: show(['setRecurrence']) },
		routing: { send: { type: 'body', property: 'recurring_config.frequency' } },
	},
	{
		displayName: 'Every',
		name: 'recurringInterval',
		description: 'Repeat every this many days, weeks, months or years (1 to 12)',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 12 },
		default: 1,
		displayOptions: { show: show(['setRecurrence']) },
		routing: { send: { type: 'body', property: 'recurring_config.interval' } },
	},
	{
		displayName: 'Occurrences',
		name: 'recurringMaxCount',
		description: 'How many meetings the series has (up to 24)',
		type: 'number',
		typeOptions: { minValue: 0, maxValue: 24 },
		default: 4,
		displayOptions: { show: show(['setRecurrence']) },
		routing: { send: { type: 'body', property: 'recurring_config.max_count' } },
	},
	{
		displayName: 'Fixed Number of Occurrences',
		name: 'recurringFixedCount',
		description:
			"Whether every booking gets exactly 'Occurrences' meetings. Off lets the attendee choose up to that many.",
		type: 'boolean',
		default: true,
		displayOptions: { show: show(['setRecurrence']) },
		routing: {
			send: {
				type: 'body',
				property: 'recurring_config.is_count_fixed',
				// FluentBooking validates this with 'in:true,false', which refuses JSON booleans
				value: '={{ $value ? "true" : "false" }}',
			},
		},
	},

	// Set One-Off Times
	{
		displayName: 'Times',
		name: 'oneOffTimes',
		description:
			"The offered times as JSON: each date (YYYY-MM-DD) with a list of start times (HH:MM) in the host's time zone. A group event takes one time.",
		type: 'json',
		default: '{\n  "2026-12-20": ["09:00", "14:00"]\n}',
		required: true,
		displayOptions: { show: show(['setOneOffTimes']) },
		routing: {
			send: {
				type: 'body',
				property: 'available_times',
				value: '={{ typeof $value === "string" ? JSON.parse($value || "{}") : $value }}',
			},
		},
	},
	...optionalFields({ displayName: 'Options', name: 'options', show: show(['setOneOffTimes']) }, [
		{
			displayName: 'Reserve Times',
			name: 'reserveTime',
			description:
				"Whether to block these times on the host's calendar now, before anyone books them",
			type: 'boolean',
			default: false,
			displayOptions: { show: show(['setOneOffTimes']) },
			routing: { send: { type: 'body', property: 'reserve_time' } },
		},
	]),

	// Get One-Off Times
	...optionalFields({ displayName: 'Options', name: 'options', show: show(['getOneOffTimes']) }, [
		{
			displayName: 'From',
			name: 'oneOffStartDate',
			description: 'List times from this date (YYYY-MM-DD). Leave empty for today.',
			type: 'string',
			default: '',
			placeholder: 'e.g. 2026-12-14',
			displayOptions: { show: show(['getOneOffTimes']) },
			routing: {
				send: { type: 'query', property: 'start_date', value: '={{ $value || undefined }}' },
			},
		},
	]),

	{
		displayName: 'Payment Settings',
		name: 'paymentSettings',
		description:
			"The event type's payment settings as JSON, as 'Get Payment Settings' returns them under 'settings'. 'enabled' is \"yes\" or \"no\"; a paid event type needs 'driver' (native or woo) and, for native, one enabled method and an amount for every item.",
		type: 'json',
		default: '{\n  "enabled": "no"\n}',
		required: true,
		displayOptions: { show: show(['updatePaymentSettings']) },
	},
	{
		displayName: 'SMS Notifications',
		name: 'smsNotifications',
		description:
			"Every SMS notification, keyed by name, as 'Get SMS Notifications' returns it. Each has 'title', 'enabled', 'is_host' and 'sms' (body, number, send_to, timing).",
		type: 'json',
		default: '{}',
		required: true,
		displayOptions: { show: show(['updateSmsNotifications']) },
	},
];
