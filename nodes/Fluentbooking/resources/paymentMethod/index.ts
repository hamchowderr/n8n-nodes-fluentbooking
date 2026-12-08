import type { INodeProperties } from 'n8n-workflow';
import { jsonToBody } from '../../shared/fluentbooking';
import { operationRouting, optionalFields } from '../../shared/routing';

/**
 * Site-wide payment gateways (FluentBooking Pro): Stripe, PayPal and offline
 * payments, which paid event types take payments through.
 */

const resource = 'paymentMethod';
const show = (operation: string[]) => ({ resource: [resource], operation });

const base = '/integrations/settings/payment-methods';

const methodField = (operations: string[], sendAs: 'body' | 'query'): INodeProperties => ({
	displayName: 'Payment Method',
	name: 'method',
	description: 'The payment gateway',
	type: 'options',
	options: [
		{ name: 'Offline', value: 'offline' },
		{ name: 'PayPal', value: 'paypal' },
		{ name: 'Stripe', value: 'stripe' },
	],
	default: 'stripe',
	displayOptions: { show: show(operations) },
	routing: { send: { type: sendAs, property: 'method' } },
});

export const paymentMethodOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [
		{
			name: 'Disconnect Account',
			value: 'disconnect',
			action: 'Disconnect payment account',
			description:
				"Requires FluentBooking Pro. Remove Stripe's test or live account keys. Only Stripe has accounts to disconnect. Needs a WordPress administrator.",
			routing: operationRouting({ method: 'POST', path: `${base}/disconnect`, pro: true }),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get payment method',
			description:
				"Requires FluentBooking Pro. Get a gateway's settings and the fields its settings screen shows.",
			routing: operationRouting({ method: 'GET', path: base, pro: true }),
		},
		{
			name: 'Get Connect Info',
			value: 'getConnectInfo',
			action: 'Get payment connect info',
			description:
				"Requires FluentBooking Pro. Get the links that connect a gateway account, such as Stripe Connect's test and live links.",
			routing: operationRouting({ method: 'GET', path: `${base}/connect/info`, pro: true }),
		},
		{
			name: 'Get Currencies',
			value: 'getCurrencies',
			action: 'Get payment currencies',
			description: 'Requires FluentBooking Pro. List the currencies payments can be taken in.',
			routing: operationRouting({
				method: 'GET',
				path: `${base}/currencies`,
				pro: true,
				rootProperty: 'data',
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many payment methods',
			description:
				'Requires FluentBooking Pro. List the gateways the site offers. Empty while the Payments module is off.',
			routing: operationRouting({ method: 'GET', path: `${base}/all`, pro: true }),
		},
		{
			name: 'Get WooCommerce Products',
			value: 'getWooProducts',
			action: 'Get woo commerce products',
			description:
				'Requires FluentBooking Pro. Find published simple WooCommerce products, up to 100, for event types paid through WooCommerce.',
			routing: operationRouting({
				method: 'GET',
				path: '/integrations/options/woo-products',
				pro: true,
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update payment method',
			description:
				"Requires FluentBooking Pro. Save a gateway's settings. Needs a WordPress administrator. FluentBooking Pro 2.6.0 answers with the settings as they were before the change; Get returns the new ones.",
			routing: operationRouting({
				method: 'POST',
				path: base,
				pro: true,
				preSend: [jsonToBody('paymentSettings', 'Settings', 'settings')],
			}),
		},
	],
	default: 'getAll',
};

export const paymentMethodFields: INodeProperties[] = [
	methodField(['get', 'getConnectInfo'], 'query'),
	methodField(['disconnect', 'update'], 'body'),
	{
		displayName: 'Mode',
		name: 'mode',
		description: 'Which account to disconnect',
		type: 'options',
		options: [
			{ name: 'Live', value: 'live' },
			{ name: 'Test', value: 'test' },
		],
		default: 'test',
		displayOptions: { show: show(['disconnect']) },
		routing: { send: { type: 'body', property: 'mode' } },
	},
	{
		displayName: 'Settings',
		name: 'paymentSettings',
		description:
			"The gateway's settings as JSON, with the keys of 'settings' from Get, such as is_active (yes/no), payment_label and payment_mode. An active PayPal needs paypal_email; an active Stripe needs keys for the chosen mode.",
		type: 'json',
		default: '{\n  "is_active": "yes",\n  "payment_label": ""\n}',
		required: true,
		displayOptions: { show: show(['update']) },
	},
	...optionalFields({ displayName: 'Options', name: 'options', show: show(['getWooProducts']) }, [
		{
			displayName: 'Search',
			name: 'search',
			description: 'Text to find in the product title; empty lists the first 100',
			type: 'string',
			default: '',
			displayOptions: { show: show(['getWooProducts']) },
			routing: { send: { type: 'query', property: 'search', value: '={{ $value || undefined }}' } },
		},
		{
			displayName: 'Include Product ID',
			name: 'includeId',
			description:
				'A product to add to the list even when the search leaves it out, such as the one already chosen',
			type: 'number',
			default: 0,
			displayOptions: { show: show(['getWooProducts']) },
			routing: {
				send: { type: 'query', property: 'include_id', value: '={{ $value || undefined }}' },
			},
		},
	]),
];
