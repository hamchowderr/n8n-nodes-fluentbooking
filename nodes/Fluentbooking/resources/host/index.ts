import type { INodeProperties } from 'n8n-workflow';
import { jsonToBody } from '../../shared/fluentbooking';
import { operationRouting, optionalFields } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['host'], operation });
const integration = '/integrations/{hostId}';

export const hostOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['host'] } },
	options: [
		{
			name: 'Connect Zoom',
			value: 'connectZoom',
			action: 'Connect zoom for host',
			description:
				"Requires FluentBooking Pro. Connect a host's Zoom Server-to-Server OAuth app, so their bookings get Zoom meetings. One per host.",
			routing: operationRouting({
				method: 'POST',
				path: '/integrations/zoom/save-user-account',
				pro: true,
			}),
		},
		{
			name: 'Disconnect Integration',
			value: 'disconnectIntegration',
			action: 'Disconnect host integration',
			description:
				"Requires FluentBooking Pro. Remove one of a host's integration accounts, by its integration key.",
			routing: operationRouting({ method: 'POST', path: `${integration}/disconnect`, pro: true }),
		},
		{
			name: 'Disconnect Zoom',
			value: 'disconnectZoom',
			action: 'Disconnect zoom for host',
			description: 'Requires FluentBooking Pro. Remove a Zoom connection, by its connection ID.',
			routing: operationRouting({
				method: 'POST',
				path: '/integrations/zoom/disconnect',
				pro: true,
			}),
		},
		{
			name: 'Get Integration Settings',
			value: 'getIntegrationSettings',
			action: 'Get host integration settings',
			description:
				"Requires FluentBooking Pro. Get a host's settings for one integration, by its integration key.",
			routing: operationRouting({ method: 'GET', path: `${integration}/settings`, pro: true }),
		},
		{
			name: 'Get Integrations Menu',
			value: 'getIntegrationsMenu',
			action: 'Get host integrations menu',
			description:
				"Requires FluentBooking Pro. List the integrations a host can set up, with each one's key.",
			routing: operationRouting({
				method: 'GET',
				path: '/integrations/menu',
				pro: true,
				rootProperty: 'menu_items',
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many hosts',
			description: 'List the people who host meetings, each with their calendar ID',
			routing: operationRouting({ method: 'GET', path: '/admin/all-hosts', rootProperty: 'hosts' }),
		},
		{
			name: 'Get Others',
			value: 'getOthers',
			action: 'Get other hosts',
			description: "List the hosts with a calendar, other than the credential's user",
			routing: operationRouting({
				method: 'GET',
				path: '/admin/other-hosts',
				rootProperty: 'hosts',
			}),
		},
		{
			name: 'Get Zoom Users',
			value: 'getZoomUsers',
			action: 'Get zoom users',
			description:
				'Requires FluentBooking Pro. List the hosts with a connected Zoom account, and whether the current user has one.',
			routing: operationRouting({
				method: 'GET',
				path: '/integrations/zoom/connected-users',
				pro: true,
			}),
		},
		{
			name: 'Search Users',
			value: 'searchUsers',
			action: 'Search users for host',
			description:
				'Find WordPress users (subscribers aside) who can host or be added to an event type, up to 50',
			routing: operationRouting({
				method: 'GET',
				path: '/admin/remaining-hosts',
				rootProperty: 'hosts',
			}),
		},
		{
			name: 'Update Integration Settings',
			value: 'updateIntegrationSettings',
			action: 'Update host integration settings',
			description:
				"Requires FluentBooking Pro. Save a host's settings for one integration, by its integration key.",
			routing: operationRouting({
				method: 'POST',
				path: `${integration}/settings`,
				pro: true,
				preSend: [jsonToBody('integrationSettings', 'Settings', 'settings')],
			}),
		},
	],
	default: 'getAll',
};

export const hostFields: INodeProperties[] = [
	...optionalFields(
		{
			displayName: 'Filters',
			name: 'filters',
			show: { resource: ['host'], operation: ['searchUsers'] },
		},
		[
			{
				displayName: 'Search',
				name: 'search',
				description: 'Text to find in the name, username or email; empty lists the first 50',
				type: 'string',
				default: '',
				displayOptions: { show: { resource: ['host'], operation: ['searchUsers'] } },
				routing: {
					send: { type: 'query', property: 'search', value: '={{ $value || undefined }}' },
				},
			},
		],
	),
	{
		displayName: 'Host ID',
		name: 'hostId',
		description: "The host's WordPress user ID ('user_id' of a host or calendar)",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: {
			show: show(['disconnectIntegration', 'getIntegrationSettings', 'updateIntegrationSettings']),
		},
	},
	{
		displayName: 'Host ID',
		name: 'hostId',
		description: "The host's WordPress user ID ('user_id' of a host or calendar)",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['connectZoom']) },
		routing: { send: { type: 'body', property: 'user_id' } },
	},
	...(
		['disconnectIntegration', 'getIntegrationSettings', 'updateIntegrationSettings'] as const
	).map(
		(operation): INodeProperties => ({
			displayName: 'Integration Key',
			name: 'settingsKey',
			description:
				"The integration's key, as 'Get Integrations Menu' lists it. FluentBooking Pro 2.6.0 offers google_calendar.",
			type: 'string',
			default: '',
			required: true,
			displayOptions: { show: show([operation]) },
			routing: {
				send: {
					type: operation === 'getIntegrationSettings' ? 'query' : 'body',
					property: 'settings_key',
				},
			},
		}),
	),
	{
		displayName: 'Settings',
		name: 'integrationSettings',
		description: "The integration's settings as JSON, as 'Get Integration Settings' returns them",
		type: 'json',
		default: '{}',
		required: true,
		displayOptions: { show: show(['updateIntegrationSettings']) },
	},
	{
		displayName: 'Zoom Account ID',
		name: 'zoomAccountId',
		description: "The Account ID of the host's Zoom Server-to-Server OAuth app",
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: show(['connectZoom']) },
		routing: { send: { type: 'body', property: 'zoom_credentials.account_id' } },
	},
	{
		displayName: 'Zoom Client ID',
		name: 'zoomClientId',
		description: "The app's Client ID",
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: show(['connectZoom']) },
		routing: { send: { type: 'body', property: 'zoom_credentials.client_id' } },
	},
	{
		displayName: 'Zoom Client Secret',
		name: 'zoomClientSecret',
		description: "The app's Client Secret",
		type: 'string',
		typeOptions: { password: true },
		default: '',
		required: true,
		displayOptions: { show: show(['connectZoom']) },
		routing: { send: { type: 'body', property: 'zoom_credentials.client_secret' } },
	},
	{
		displayName: 'Zoom Connection ID',
		name: 'zoomConnectionId',
		description: "The connection's ID, as each item from 'Get Zoom Users' gives it",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['disconnectZoom']) },
		routing: { send: { type: 'body', property: 'connected_id' } },
	},
];
