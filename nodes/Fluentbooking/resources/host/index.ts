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
	],
	default: 'getAll',
};

export const hostFields: INodeProperties[] = [];
