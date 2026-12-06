import type { INodeProperties } from 'n8n-workflow';
import { operationRouting } from '../../shared/routing';

export const hostOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['host'] } },
	options: [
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
			routing: operationRouting({ method: 'GET', path: '/admin/other-hosts', rootProperty: 'hosts' }),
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
	],
	default: 'getAll',
};

export const hostFields: INodeProperties[] = [
	{
		displayName: 'Search',
		name: 'search',
		description: 'Text to find in the name, username or email; empty lists the first 50',
		type: 'string',
		default: '',
		displayOptions: { show: { resource: ['host'], operation: ['searchUsers'] } },
		routing: { send: { type: 'query', property: 'search', value: '={{ $value || undefined }}' } },
	},
];
