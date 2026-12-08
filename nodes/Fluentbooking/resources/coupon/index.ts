import type { INodeProperties } from 'n8n-workflow';
import { getManyFields, operationRouting, optionalFields } from '../../shared/routing';

/**
 * Discount codes for paid event types (FluentBooking Pro). The Coupon add-on
 * must be on (Setting: Update Add-on Settings, coupon.enabled yes); until then
 * the coupon routes don't exist.
 */

const resource = 'coupon';
const show = (operation: string[]) => ({ resource: [resource], operation });
const coupon = (property: string) => ({
	send: { type: 'body' as const, property: `coupon.${property}` },
});
const yesNo = (property: string) => ({
	send: {
		type: 'body' as const,
		property: `coupon.${property}`,
		value: '={{ $value ? "yes" : "no" }}',
	},
});

const NEEDS_MODULE = 'Needs the Coupon add-on turned on.';

export const couponOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [
		{
			name: 'Create',
			value: 'create',
			action: 'Create coupon',
			description: `Requires FluentBooking Pro. Add a discount code for paid event types. ${NEEDS_MODULE}`,
			routing: operationRouting({
				method: 'POST',
				path: '/coupons',
				pro: true,
				rootProperty: 'coupon',
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete coupon',
			description: `Requires FluentBooking Pro. Permanently remove a coupon. ${NEEDS_MODULE}`,
			routing: operationRouting({
				method: 'DELETE',
				path: '/coupons/{couponId}',
				pro: true,
				deleted: true,
			}),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get coupon',
			description: `Requires FluentBooking Pro. Retrieve a coupon by ID. ${NEEDS_MODULE}`,
			routing: operationRouting({
				method: 'GET',
				path: '/coupons/{couponId}',
				pro: true,
				rootProperty: 'coupon',
			}),
		},
		{
			name: 'Get Codes for Event Type',
			value: 'getForEventType',
			action: 'Get coupon codes for event type',
			description: `Requires FluentBooking Pro. List the coupon codes an event type accepts. ${NEEDS_MODULE}`,
			routing: operationRouting({
				method: 'GET',
				path: '/coupons/event/{eventId}',
				pro: true,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many coupons',
			description: `Requires FluentBooking Pro. List coupons, newest first. ${NEEDS_MODULE}`,
			routing: operationRouting({
				method: 'GET',
				path: '/coupons',
				pro: true,
				rootProperty: 'coupons',
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update coupon',
			description: `Requires FluentBooking Pro. Replace a coupon. Fields left out are reset to their defaults, including the usage count. ${NEEDS_MODULE}`,
			routing: operationRouting({
				method: 'PUT',
				path: '/coupons/{couponId}',
				pro: true,
				rootProperty: 'coupon',
			}),
		},
	],
	default: 'getAll',
};

export const couponFields: INodeProperties[] = [
	{
		displayName: 'Coupon ID',
		name: 'couponId',
		description: "The coupon's ID, which 'Get Many' returns",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['delete', 'get', 'update']) },
	},
	{
		displayName: 'Event Type ID',
		name: 'eventId',
		description: "The event type's numeric ID",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['getForEventType']) },
	},
	...optionalFields({ displayName: 'Filters', name: 'filters', show: show(['getForEventType']) }, [
		{
			displayName: 'Search',
			name: 'search',
			description: 'Text to find in the codes; with a search, up to 50 codes are checked',
			type: 'string',
			default: '',
			displayOptions: { show: show(['getForEventType']) },
			routing: { send: { type: 'query', property: 'search', value: '={{ $value || undefined }}' } },
		},
	]),
	{
		displayName: 'Coupon Code',
		name: 'couponCode',
		description: 'The code attendees enter. Must be unique.',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. WELCOME10',
		displayOptions: { show: show(['create', 'update']) },
		routing: coupon('coupon_code'),
	},
	{
		displayName: 'Title',
		name: 'title',
		description: 'A name for the coupon, shown to hosts',
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: show(['create', 'update']) },
		routing: coupon('title'),
	},
	{
		displayName: 'Discount',
		name: 'discount',
		description: "The discount, at least 1: a percentage or an amount, by 'Discount Type'",
		type: 'number',
		typeOptions: { minValue: 1, numberPrecision: 2 },
		default: 10,
		required: true,
		displayOptions: { show: show(['create', 'update']) },
		routing: coupon('discount'),
	},
	{
		displayName: 'Discount Type',
		name: 'discountType',
		type: 'options',
		options: [
			{ name: 'Fixed Amount', value: 'fixed' },
			{ name: 'Percentage', value: 'percentage' },
		],
		default: 'percentage',
		displayOptions: { show: show(['create', 'update']) },
		routing: coupon('discount_type'),
	},
	{
		displayName: 'Additional Fields',
		name: 'couponFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: show(['create', 'update']) },
		options: [
			{
				displayName: 'Allowed Event Type IDs',
				name: 'allowedEventIds',
				description:
					'Comma-separated IDs of the event types the coupon works on. Empty: all paid event types.',
				type: 'string',
				default: '',
				placeholder: 'e.g. 1, 4',
				routing: {
					send: {
						type: 'body',
						property: 'coupon.allowed_event_ids',
						value:
							'={{ String($value).split(",").map(id => id.trim()).filter(id => id !== "").map(Number) }}',
					},
				},
			},
			{
				displayName: 'End Date',
				name: 'endDate',
				description: 'When the coupon stops working, in the site time zone (YYYY-MM-DD HH:mm)',
				type: 'string',
				default: '',
				placeholder: 'e.g. 2027-01-31 23:59',
				routing: coupon('end_date'),
			},
			{
				displayName: 'Failure Messages',
				name: 'failedMessage',
				description:
					'What attendees see when the coupon is refused. Empty ones use the default text.',
				type: 'fixedCollection',
				default: {},
				options: [
					{
						displayName: 'Messages',
						name: 'messages',
						values: [
							{ displayName: 'Expired', name: 'expired', type: 'string', default: '' },
							{ displayName: 'Invalid', name: 'invalid', type: 'string', default: '' },
							{ displayName: 'Limit Reached', name: 'limit_reached', type: 'string', default: '' },
							{ displayName: 'Minimum Not Met', name: 'min_purchase', type: 'string', default: '' },
							{ displayName: 'Not Stackable', name: 'stackable', type: 'string', default: '' },
						],
					},
				],
				routing: {
					send: {
						type: 'body',
						property: 'coupon.failed_message',
						value:
							'={{ Object.fromEntries(Object.entries($value.messages ?? {}).filter(([, text]) => text !== "")) }}',
					},
				},
			},
			{
				displayName: 'Internal Note',
				name: 'internalNote',
				description: 'A note for hosts only',
				type: 'string',
				default: '',
				routing: coupon('internal_note'),
			},
			{
				displayName: 'Maximum Discount',
				name: 'maxDiscountAmount',
				description: 'The most a percentage coupon takes off, as a whole amount. 0: no cap.',
				type: 'number',
				default: 0,
				routing: coupon('max_discount_amount'),
			},
			{
				displayName: 'Minimum Purchase',
				name: 'minPurchaseAmount',
				description: 'The smallest booking total the coupon works on, as a whole amount. 0: any.',
				type: 'number',
				default: 0,
				routing: coupon('min_purchase_amount'),
			},
			{
				displayName: 'Per Attendee Limit',
				name: 'perUserLimit',
				description: 'How many times one attendee may use the coupon. 0: no limit.',
				type: 'number',
				default: 0,
				routing: coupon('per_user_limit'),
			},
			{
				displayName: 'Stackable',
				name: 'stackable',
				description: 'Whether the coupon can be used with other coupons',
				type: 'boolean',
				default: false,
				routing: yesNo('stackable'),
			},
			{
				displayName: 'Start Date',
				name: 'startDate',
				description: 'When the coupon starts working, in the site time zone (YYYY-MM-DD HH:mm)',
				type: 'string',
				default: '',
				placeholder: 'e.g. 2027-01-01 00:00',
				routing: coupon('start_date'),
			},
			{
				displayName: 'Status',
				name: 'status',
				description: 'Active is the default',
				type: 'options',
				options: [
					{ name: 'Active', value: 'active' },
					{ name: 'Expired', value: 'expired' },
					{ name: 'Inactive', value: 'inactive' },
					{ name: 'Scheduled', value: 'scheduled' },
				],
				default: 'active',
				routing: coupon('status'),
			},
			{
				displayName: 'Total Limit',
				name: 'totalLimit',
				description: 'How many times the coupon can be used in all. 0: no limit.',
				type: 'number',
				default: 0,
				routing: coupon('total_limit'),
			},
			{
				displayName: 'Usage Count',
				name: 'usageCount',
				description:
					"How many times it has been used. Send the current count on Update, or it's reset to 0.",
				type: 'number',
				default: 0,
				routing: coupon('usage_count'),
			},
		],
	},
	...getManyFields(show(['getAll'])),
];
