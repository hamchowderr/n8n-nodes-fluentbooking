import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
	PostReceiveAction,
} from 'n8n-workflow';
import { operationRouting } from '../../shared/routing';

const show = (operation: string[]) => ({ resource: ['report'], operation });

/** postReceive: drops each widget's SVG icon, which is markup for the admin screen only. */
const withoutIcons: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	return items.map((item) => {
		const json: IDataObject = { ...item.json };
		delete json.icon;
		return { ...item, json };
	});
};

export const reportOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['report'] } },
	options: [
		{
			name: 'Get Overview',
			value: 'getOverview',
			action: 'Get booking overview',
			description:
				'Get the dashboard totals: bookings, completed, cancelled and so on, one item per figure',
			routing: operationRouting({
				method: 'GET',
				path: '/reports',
				rootProperty: 'overview',
				postReceive: [withoutIcons],
			}),
		},
	],
	default: 'getOverview',
};

export const reportFields: INodeProperties[] = [
	{
		displayName: 'Options',
		name: 'reportOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['getOverview']) },
		options: [
			{
				displayName: 'From',
				name: 'startTime',
				description:
					"Start of the period, in the site's time zone. Set 'To' as well, or the totals cover all time.",
				type: 'dateTime',
				default: '',
				routing: { send: { type: 'query', property: 'startTime' } },
			},
			{
				displayName: 'To',
				name: 'endTime',
				description: "End of the period, in the site's time zone. Set 'From' as well.",
				type: 'dateTime',
				default: '',
				routing: { send: { type: 'query', property: 'endTime' } },
			},
		],
	},
];
