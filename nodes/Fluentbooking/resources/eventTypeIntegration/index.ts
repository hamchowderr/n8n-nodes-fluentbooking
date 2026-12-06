import type { INodeProperties } from 'n8n-workflow';
import { calendarLocator, eventLocator } from '../../shared/descriptions';
import { jsonToBody } from '../../shared/fluentbooking';
import { getManyFields, operationRouting } from '../../shared/routing';

/**
 * An event type's integration feeds: what FluentBooking does in another
 * plugin (FluentCRM, FluentBoards, …) when the event type is booked. The API
 * stores each feed as a meta row; `integration_name` picks the plugin.
 */

const resource = 'eventTypeIntegration';
const show = (operation: string[]) => ({ resource: [resource], operation });
const body = (property: string) => ({ send: { type: 'body' as const, property } });
const query = (property: string) => ({ send: { type: 'query' as const, property } });

const base = '/calendars/{calendarId}/events/{eventId}/integrations';
const feed = `${base}/{integrationId}`;

/** Integrations free FluentBooking 2.6.0 offers when the other plugin is active. */
const INTEGRATION_OPTIONS = [
	{ name: 'FluentBoards', value: 'fluentboards' },
	{ name: 'FluentCRM', value: 'fluentcrm' },
];

export const eventTypeIntegrationOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [
		{
			name: 'Change Status',
			value: 'changeStatus',
			action: 'Change event type integration status',
			description: 'Turn an integration feed on or off without changing its settings',
			routing: operationRouting({ method: 'POST', path: feed }),
		},
		{
			name: 'Copy',
			value: 'copy',
			action: 'Copy event type integrations',
			description: "Add copies of another event type's integration feeds to this event type",
			routing: operationRouting({ method: 'POST', path: `${base}/clone` }),
		},
		{
			name: 'Create',
			value: 'create',
			action: 'Create event type integration',
			description:
				"Add an integration feed to an event type. Start from 'Get Template' for the settings.",
			routing: operationRouting({
				method: 'POST',
				path: feed,
				preSend: [jsonToBody('integrationSettings', 'Settings', 'integration')],
			}),
		},
		{
			name: 'Create CRM Tag or List',
			value: 'createCrmTaxonomy',
			action: 'Create CRM tag or list',
			description: 'Create a FluentCRM tag or list to use in a FluentCRM integration feed',
			routing: operationRouting({
				method: 'POST',
				path: `${feed}/crm-taxonomy`,
				rootProperty: 'item',
			}),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete event type integration',
			description: 'Permanently remove an integration feed from an event type',
			routing: operationRouting({ method: 'DELETE', path: feed, deleted: true }),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get event type integration',
			description: 'Retrieve an integration feed with its settings and the fields it can set',
			routing: operationRouting({ method: 'GET', path: feed }),
		},
		{
			name: 'Get Config Field Options',
			value: 'getConfigFieldOptions',
			action: 'Get event type integration field options',
			description: 'Retrieve the choices a setting of an integration feed offers, given its other settings',
			routing: operationRouting({
				method: 'GET',
				path: `${feed}/config-field-options`,
				rootProperty: 'field_options',
			}),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many event type integrations',
			description: "List an event type's integration feeds",
			routing: operationRouting({ method: 'GET', path: base, rootProperty: 'feeds' }),
		},
		{
			name: 'Get Merge Fields',
			value: 'getMergeFields',
			action: 'Get event type integration merge fields',
			description: 'List the fields of the chosen list in the other plugin that a feed can fill',
			routing: operationRouting({
				method: 'GET',
				path: `${feed}/merge-fields`,
				rootProperty: 'merge_fields',
			}),
		},
		{
			name: 'Get Template',
			value: 'getTemplate',
			action: 'Get event type integration template',
			description:
				"Retrieve the default settings of a new feed for an integration, for use in 'Create'",
			routing: operationRouting({ method: 'GET', path: feed }),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update event type integration',
			description: "Replace an integration feed's settings. Start from 'Get'.",
			routing: operationRouting({
				method: 'POST',
				path: feed,
				preSend: [jsonToBody('integrationSettings', 'Settings', 'integration')],
			}),
		},
	],
	default: 'getAll',
};

const all = [
	'changeStatus',
	'copy',
	'create',
	'createCrmTaxonomy',
	'delete',
	'get',
	'getAll',
	'getConfigFieldOptions',
	'getMergeFields',
	'getTemplate',
	'update',
];
const withFeedId = [
	'changeStatus',
	'createCrmTaxonomy',
	'delete',
	'get',
	'getConfigFieldOptions',
	'getMergeFields',
	'update',
];

export const eventTypeIntegrationFields: INodeProperties[] = [
	{ ...calendarLocator, displayOptions: { show: show(all) } },
	{ ...eventLocator, displayOptions: { show: show(all) } },
	{
		displayName: 'Integration Feed ID',
		name: 'integrationId',
		description: "The feed's ID, which 'Get Many' returns",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(withFeedId) },
	},
	{
		// A new feed is saved, and its template read, through feed ID 0.
		displayName: 'New Feed',
		name: 'integrationId',
		type: 'hidden',
		default: 0,
		displayOptions: { show: show(['create', 'getTemplate']) },
	},
	{
		displayName: 'Integration',
		name: 'integrationName',
		description: 'The plugin the feed works with',
		type: 'options',
		options: INTEGRATION_OPTIONS,
		default: 'fluentcrm',
		displayOptions: {
			show: show(['get', 'getConfigFieldOptions', 'getMergeFields', 'getTemplate']),
		},
		routing: query('integration_name'),
	},
	{
		displayName: 'Integration',
		name: 'integrationName',
		description: 'The plugin the feed works with',
		type: 'options',
		options: INTEGRATION_OPTIONS,
		default: 'fluentcrm',
		displayOptions: { show: show(['create']) },
		routing: body('integration_name'),
	},
	{
		displayName: 'Settings',
		name: 'integrationSettings',
		description:
			"The feed's settings as JSON: 'settings' from 'Get Template' (to create) or 'Get' (to update), edited. An enabled feed needs 'name', 'email' and 'event_trigger', a list such as [\"after_booking_scheduled\"].",
		type: 'json',
		default: '{}',
		required: true,
		displayOptions: { show: show(['create', 'update']) },
	},
	{
		displayName: 'Enabled',
		name: 'feedEnabled',
		description: 'Whether the feed runs when the event type is booked',
		type: 'boolean',
		default: true,
		displayOptions: { show: show(['changeStatus']) },
		routing: body('status'),
	},
	{
		displayName: 'Copy From Event Type ID',
		name: 'fromEventId',
		description: 'The ID of the event type whose integration feeds are copied',
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['copy']) },
		routing: body('from_event_id'),
	},
	{
		displayName: 'List ID',
		name: 'listId',
		description: 'The ID of the list in the other plugin, e.g. a FluentCRM list',
		type: 'string',
		default: '',
		displayOptions: { show: show(['getMergeFields']) },
		routing: query('list_id'),
	},
	{
		displayName: 'Current Settings',
		name: 'currentSettings',
		description: "The feed's settings chosen so far, as JSON. The choices offered depend on them.",
		type: 'json',
		default: '{}',
		displayOptions: { show: show(['getConfigFieldOptions']) },
		routing: { send: { type: 'query', property: 'settings', value: '={{ typeof $value === "string" ? JSON.parse($value || "{}") : $value }}' } },
	},
	{
		displayName: 'Type',
		name: 'taxonomyType',
		type: 'options',
		options: [
			{ name: 'List', value: 'lists' },
			{ name: 'Tag', value: 'tags' },
		],
		default: 'tags',
		displayOptions: { show: show(['createCrmTaxonomy']) },
		routing: body('type'),
	},
	{
		displayName: 'Title',
		name: 'taxonomyTitle',
		description: 'The name of the new tag or list',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. Booked a Call',
		displayOptions: { show: show(['createCrmTaxonomy']) },
		routing: body('title'),
	},

	...getManyFields(show(['getAll']), { paginated: false }),
];
