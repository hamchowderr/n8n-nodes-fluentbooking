import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
	PostReceiveAction,
} from 'n8n-workflow';
import { operationRouting, optionalFields } from '../../shared/routing';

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

/**
 * postReceive: one item per day (week or month on long ranges) with the
 * number of bookings made then, by status, from the three date → count maps.
 */
const toGraphItems: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const response = items[0]?.json ?? {};
	const series: Record<string, string> = {
		booked: 'booked_stats',
		completed: 'completed_stats',
		cancelled: 'cancelled_stats',
	};
	const rows = new Map<string, IDataObject>();
	for (const [field, key] of Object.entries(series)) {
		const counts = (response[key] ?? {}) as IDataObject;
		for (const [date, count] of Object.entries(counts)) {
			const row = rows.get(date) ?? { date, booked: 0, completed: 0, cancelled: 0 };
			row[field] = count;
			rows.set(date, row);
		}
	}
	return [...rows.values()].map((json) => ({ json }));
};

export const reportOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['report'] } },
	options: [
		{
			name: 'Get Activities',
			value: 'getActivities',
			action: 'Get booking activity log',
			description:
				'List the latest 100 booking activities (status changes, emails, errors), newest first',
			routing: operationRouting({
				method: 'GET',
				path: '/reports/activities',
				rootProperty: 'activities',
			}),
		},
		{
			name: 'Get Graph',
			value: 'getGraph',
			action: 'Get booking graph',
			description:
				'Count bookings made per day by status (booked, completed, cancelled), as the dashboard graph. One item per day.',
			routing: operationRouting({
				method: 'GET',
				path: '/reports/graph-reports',
				postReceive: [toGraphItems],
			}),
		},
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
	...optionalFields({ displayName: 'Options', name: 'graphOptions', show: show(['getGraph']) }, [
		{
			displayName: 'From',
			name: 'graphFrom',
			description:
				'First day, as YYYY-MM-DD. Empty means 6 days ago. Over 62 days the counts are per week, over 92 per month.',
			type: 'string',
			default: '',
			placeholder: 'e.g. 2026-12-01',
			displayOptions: { show: show(['getGraph']) },
			routing: {
				send: { type: 'query', property: 'date_range[0]', value: '={{ $value || undefined }}' },
			},
		},
		{
			displayName: 'To',
			name: 'graphTo',
			description:
				'The day the count stops, as YYYY-MM-DD: it is not counted itself. Empty means tomorrow.',
			type: 'string',
			default: '',
			placeholder: 'e.g. 2026-12-31',
			displayOptions: { show: show(['getGraph']) },
			routing: {
				send: { type: 'query', property: 'date_range[1]', value: '={{ $value || undefined }}' },
			},
		},
	]),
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
