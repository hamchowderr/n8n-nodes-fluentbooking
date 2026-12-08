import type {
	IDataObject,
	IExecuteSingleFunctions,
	INodeExecutionData,
	INodeProperties,
	PostReceiveAction,
} from 'n8n-workflow';
import { scheduleLocator, WEEKDAY_OPTIONS } from '../../shared/descriptions';
import { weeklyHoursToBody } from '../../shared/fluentbooking';
import {
	getManyFields,
	operationRouting,
	outputFields,
	optionalFields,
} from '../../shared/routing';

/** Fields kept by 'Simplified' for an availability schedule. */
const SCHEDULE_SIMPLE_FIELDS = [
	'id',
	'title',
	'host_name',
	'usage_count',
	'settings',
	'created_at',
];

/** Every field a schedule has in the list and get responses (free 2.6.0, nodes-lab, 2026-12-05). */
const SCHEDULE_ALL_FIELDS = [
	'created_at',
	'host_avatar',
	'host_name',
	'id',
	'settings',
	'title',
	'usage_count',
];

/**
 * postReceive: Create, Update and Clone answer with the stored row (`key` is the
 * title, `object_id` the host, `value` the settings). Rename those to the names
 * Get uses, so every operation returns the same shape.
 */
export const asSchedule: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	return items.map((item) => {
		const row = item.json;
		if (!('key' in row) || !('value' in row)) return item;
		const json: IDataObject = {
			id: row.id,
			title: row.key,
			host_user_id: row.object_id,
			settings: row.value,
			created_at: row.created_at,
			updated_at: row.updated_at,
		};
		return { ...item, json };
	});
};

const show = (operation: string[]) => ({ resource: ['availabilitySchedule'], operation });

export const availabilityScheduleOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['availabilitySchedule'] } },
	options: [
		{
			name: 'Clone',
			value: 'clone',
			action: 'Clone availability schedule',
			description: 'Copy a schedule to the user in the credential, with "(Clone)" after its title',
			routing: operationRouting({
				method: 'POST',
				path: '/availability/{scheduleId}/clone',
				rootProperty: 'schedule',
				postReceive: [asSchedule],
			}),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create availability schedule',
			description:
				'Add a set of weekly hours for the user in the credential. It starts with Monday to Friday, 9:00 to 17:00.',
			routing: operationRouting({
				method: 'POST',
				path: '/availability',
				rootProperty: 'schedule',
				postReceive: [asSchedule],
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete availability schedule',
			description: "Permanently remove a schedule. A host's default schedule can't be deleted.",
			routing: operationRouting({
				method: 'DELETE',
				path: '/availability/{scheduleId}',
				deleted: true,
			}),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get availability schedule',
			description: 'Retrieve a schedule with its weekly hours',
			routing: operationRouting({
				method: 'GET',
				path: '/availability/{scheduleId}',
				rootProperty: 'schedule',
				simplifyFields: SCHEDULE_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many availability schedules',
			description: 'List availability schedules, newest first',
			routing: operationRouting({
				method: 'GET',
				path: '/availability',
				rootProperty: 'availabilities.data',
				simplifyFields: SCHEDULE_SIMPLE_FIELDS,
			}),
		},
		{
			name: 'Get Usages',
			value: 'getUsages',
			action: 'Get availability schedule usages',
			description: 'List the event types that use an availability schedule',
			routing: operationRouting({
				method: 'GET',
				path: '/availability/{scheduleId}/usages',
				rootProperty: 'usages.data',
			}),
		},
		{
			name: 'Rename',
			value: 'rename',
			action: 'Rename availability schedule',
			description: "Change a schedule's title",
			routing: operationRouting({
				method: 'POST',
				path: '/availability/{scheduleId}/update-title',
			}),
		},
		{
			name: 'Set as Default',
			value: 'setDefault',
			action: 'Set availability schedule as default',
			description: "Make a schedule its host's default, used by new event types",
			routing: operationRouting({
				method: 'POST',
				path: '/availability/{scheduleId}/update-status',
			}),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update availability schedule',
			description:
				"Replace a schedule's time zone and weekly hours. Date overrides on the schedule are removed.",
			routing: operationRouting({
				method: 'POST',
				path: '/availability/{scheduleId}',
				rootProperty: 'schedule',
				preSend: [weeklyHoursToBody('schedule.settings.weekly_schedules')],
				postReceive: [asSchedule],
			}),
		},
	],
	default: 'getAll',
};

export const availabilityScheduleFields: INodeProperties[] = [
	{
		...scheduleLocator,
		displayOptions: {
			show: show(['clone', 'delete', 'get', 'getUsages', 'rename', 'setDefault', 'update']),
		},
	},

	// Create, Rename
	{
		displayName: 'Title',
		name: 'scheduleTitle',
		description: 'Name of the schedule. Each host can use a title once.',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. Weekend Hours',
		displayOptions: { show: show(['create', 'rename']) },
		routing: { send: { type: 'body', property: 'title' } },
	},
	...optionalFields(
		{ displayName: 'Additional Fields', name: 'additionalFields', show: show(['create']) },
		[
			{
				displayName: 'Time Zone',
				name: 'scheduleTimezone',
				description:
					"The schedule's time zone, as an IANA name. Leave empty for the time zone of the host's calendar.",
				type: 'string',
				default: '',
				placeholder: 'e.g. America/New_York',
				displayOptions: { show: show(['create']) },
				routing: {
					send: { type: 'body', property: 'timezone', value: '={{ $value || undefined }}' },
				},
			},
		],
	),

	// Update
	{
		displayName: 'Time Zone',
		name: 'hoursTimezone',
		description:
			"The schedule's time zone, as an IANA name. The weekly hours below are in this time zone.",
		type: 'string',
		default: 'UTC',
		required: true,
		placeholder: 'e.g. America/New_York',
		displayOptions: { show: show(['update']) },
		routing: { send: { type: 'body', property: 'schedule.settings.timezone' } },
	},
	{
		displayName: 'Available Days',
		name: 'days',
		description: "Days of the week the host takes bookings, between 'Start Time' and 'End Time'",
		type: 'multiOptions',
		options: WEEKDAY_OPTIONS,
		default: ['mon', 'tue', 'wed', 'thu', 'fri'],
		displayOptions: { show: show(['update']) },
	},
	{
		displayName: 'Start Time',
		name: 'startTime',
		description: 'When bookable hours start on each available day, in 24-hour HH:MM',
		type: 'string',
		default: '09:00',
		placeholder: 'e.g. 09:00',
		displayOptions: { show: show(['update']) },
	},
	{
		displayName: 'End Time',
		name: 'endTime',
		description: 'When bookable hours end on each available day, in 24-hour HH:MM',
		type: 'string',
		default: '17:00',
		placeholder: 'e.g. 17:00',
		displayOptions: { show: show(['update']) },
	},

	// Get Many
	...getManyFields(show(['getAll'])),
	...getManyFields(show(['getUsages'])),
	...optionalFields({ displayName: 'Filters', name: 'filters', show: show(['getAll']) }, [
		{
			displayName: 'Host User ID',
			name: 'hostId',
			description:
				"Only schedules of this host, by WordPress user ID. Leave at 0 for every host's schedules.",
			type: 'number',
			default: 0,
			displayOptions: { show: show(['getAll']) },
			routing: {
				send: { type: 'query', property: 'filters[author]', value: '={{ $value || undefined }}' },
			},
		},
	]),

	...outputFields(show(['get', 'getAll']), 'id', SCHEDULE_ALL_FIELDS),
];
