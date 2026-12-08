import type { INodeProperties } from 'n8n-workflow';
import { calendarLocator } from '../../shared/descriptions';
import { jsonToBody } from '../../shared/fluentbooking';
import { operationRouting } from '../../shared/routing';

/**
 * A host's connected accounts, set from a calendar (FluentBooking Pro): remote
 * calendars (Google, Outlook, Apple, Nextcloud) that block busy times and
 * receive new bookings, the host's Zoom account, and add-on integration feeds.
 */

const resource = 'calendarConnection';
const show = (operation: string[]) => ({ resource: [resource], operation });
const body = (property: string) => ({ send: { type: 'body' as const, property } });

const remote = '/calendars/{calendarId}/integrations/remote-calendars';
const zoom = '/calendars/{calendarId}/integrations/zoom-connection';
const feed = '/calendars/{calendarId}/integrations/general_integration_feed';

export const calendarConnectionOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [
		{
			name: 'Connect CalDAV Calendar',
			value: 'connectCalDav',
			action: 'Connect cal dav calendar',
			description:
				"Requires FluentBooking Pro. Connect the host's Apple iCloud or Nextcloud calendar with a username and app password.",
			routing: operationRouting({ method: 'POST', path: `${remote}/cal-dav-auth`, pro: true }),
		},
		{
			name: 'Connect Zoom',
			value: 'connectZoom',
			action: 'Connect zoom account',
			description:
				"Requires FluentBooking Pro. Connect the host's Zoom Server-to-Server OAuth app, so bookings get Zoom meetings.",
			routing: operationRouting({ method: 'POST', path: `${zoom}/add`, pro: true }),
		},
		{
			name: 'Disconnect Integration Feed',
			value: 'disconnectIntegrationFeed',
			action: 'Disconnect integration feed',
			description:
				"Requires FluentBooking Pro. Remove an add-on integration's settings from the calendar.",
			routing: operationRouting({ method: 'POST', path: `${feed}/disconnect`, pro: true }),
		},
		{
			name: 'Disconnect Remote Calendar',
			value: 'disconnectRemoteCalendar',
			action: 'Disconnect remote calendar',
			description:
				'Requires FluentBooking Pro. Remove a connected Google, Outlook, Apple or Nextcloud account from the host.',
			routing: operationRouting({
				method: 'POST',
				path: `${remote}/disconnect-calendar`,
				pro: true,
			}),
		},
		{
			name: 'Disconnect Zoom',
			value: 'disconnectZoom',
			action: 'Disconnect zoom account',
			description: "Requires FluentBooking Pro. Remove the host's Zoom connection.",
			routing: operationRouting({ method: 'POST', path: `${zoom}/disconnect`, pro: true }),
		},
		{
			name: 'Get Integration Feed',
			value: 'getIntegrationFeed',
			action: 'Get integration feed',
			description:
				"Requires FluentBooking Pro. Get an add-on integration's settings for the calendar.",
			routing: operationRouting({ method: 'GET', path: feed, pro: true }),
		},
		{
			name: 'Get Remote Calendars',
			value: 'getRemoteCalendars',
			action: 'Get remote calendars',
			description:
				"Requires FluentBooking Pro. Get the host's connected accounts and their calendars, the providers they can connect, and the calendar new bookings are added to.",
			routing: operationRouting({ method: 'GET', path: remote, pro: true }),
		},
		{
			name: 'Get Zoom Connection',
			value: 'getZoomConnection',
			action: 'Get zoom connection',
			description:
				"Requires FluentBooking Pro. Get the host's Zoom account, or null with the fields Connect Zoom needs.",
			routing: operationRouting({ method: 'GET', path: zoom, pro: true }),
		},
		{
			name: 'Set Booking Calendar',
			value: 'setBookingCalendar',
			action: 'Set booking calendar',
			description:
				"Requires FluentBooking Pro. Choose the remote calendar the host's new bookings are added to.",
			routing: operationRouting({ method: 'POST', path: `${remote}/sync-settings`, pro: true }),
		},
		{
			name: 'Set Conflict Calendars',
			value: 'setConflictCalendars',
			action: 'Set conflict calendars',
			description:
				"Requires FluentBooking Pro. Choose which calendars of a connected account block busy times. Replaces the account's list.",
			routing: operationRouting({
				method: 'POST',
				path: `${remote}/patch-conflicts`,
				pro: true,
			}),
		},
		{
			name: 'Update Connection Settings',
			value: 'updateConnectionSettings',
			action: 'Update connection settings',
			description:
				"Requires FluentBooking Pro. Replace a connected account's additional settings, such as Google Meet links.",
			routing: operationRouting({
				method: 'POST',
				path: `${remote}/patch-settings`,
				pro: true,
				preSend: [jsonToBody('additionalSettings', 'Additional Settings', 'additional_settings')],
			}),
		},
	],
	default: 'getRemoteCalendars',
};

export const calendarConnectionFields: INodeProperties[] = [
	{
		...calendarLocator,
		description:
			"The calendar, by its numeric ID. Connections belong to the calendar's host, so they apply to all of the host's event types.",
		displayOptions: { show: { resource: [resource] } },
	},

	// Remote calendars
	{
		displayName: 'Connection ID',
		name: 'connectionId',
		description:
			"The connected account's ID: 'db_id' of an item in 'feeds' from 'Get Remote Calendars'",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: {
			show: show(['disconnectRemoteCalendar', 'setConflictCalendars', 'updateConnectionSettings']),
		},
		routing: body('meta_id'),
	},
	{
		displayName: 'Connection ID',
		name: 'connectionId',
		description:
			"The connected account's ID: 'db_id' of an item in 'feeds' from 'Get Remote Calendars'",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['setBookingCalendar']) },
	},
	{
		displayName: 'Remote Calendar ID',
		name: 'remoteCalendarId',
		description: 'The calendar new bookings go to: \'ID\' of one of the account\'s \'remote_calendars\' with \'can_write\' yes',
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: show(['setBookingCalendar']) },
		routing: {
			send: {
				type: 'body',
				property: 'remote_calendar_config.id',
				value: '={{ $parameter.connectionId + "__||__" + $value }}',
			},
		},
	},
	{
		displayName: 'Provider',
		name: 'provider',
		description: "The connected account's provider: 'driver' of the item in 'feeds'",
		type: 'options',
		options: [
			{ name: 'Apple Calendar', value: 'apple_calendar' },
			{ name: 'Google Calendar', value: 'google' },
			{ name: 'Nextcloud', value: 'next_cloud_calendar' },
			{ name: 'Outlook', value: 'outlook' },
		],
		default: 'google',
		displayOptions: { show: show(['setBookingCalendar']) },
		routing: body('remote_calendar_config.driver'),
	},
	{
		displayName: 'Conflict Calendar IDs',
		name: 'conflictCheckIds',
		description: 'Comma-separated IDs of the account\'s calendars whose busy times block bookings (\'ID\' of items in \'remote_calendars\'). Empty clears the list.',
		type: 'string',
		default: '',
		placeholder: 'e.g. primary, team@group.calendar.google.com',
		displayOptions: { show: show(['setConflictCalendars']) },
		routing: {
			send: {
				type: 'body',
				property: 'conflict_check_ids',
				value:
					'={{ String($value).split(",").map(id => id.trim()).filter(id => id !== "") }}',
			},
		},
	},
	{
		displayName: 'Additional Settings',
		name: 'additionalSettings',
		description:
			"The account's settings as JSON, as 'additional_settings' of the item in 'feeds' shows them. Replaces them.",
		type: 'json',
		default: '{}',
		required: true,
		displayOptions: { show: show(['updateConnectionSettings']) },
	},
	{
		displayName: 'Provider',
		name: 'calDavProvider',
		description:
			'The CalDAV service to connect. Nextcloud needs its server URL set in the global Nextcloud settings first.',
		type: 'options',
		options: [
			{ name: 'Apple iCloud Calendar', value: 'apple_calendar' },
			{ name: 'Nextcloud', value: 'next_cloud_calendar' },
		],
		default: 'apple_calendar',
		displayOptions: { show: show(['connectCalDav']) },
		routing: body('driver_key'),
	},
	{
		displayName: 'Username',
		name: 'calDavUsername',
		description: 'The account username: the Apple ID email for iCloud',
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: show(['connectCalDav']) },
		routing: body('settings.username'),
	},
	{
		displayName: 'Password',
		name: 'calDavPassword',
		description: 'An app-specific password for the account',
		type: 'string',
		typeOptions: { password: true },
		default: '',
		required: true,
		displayOptions: { show: show(['connectCalDav']) },
		routing: body('settings.password'),
	},

	// Zoom
	{
		displayName: 'Zoom Account ID',
		name: 'zoomAccountId',
		description: "The Account ID of the host's Zoom Server-to-Server OAuth app",
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: show(['connectZoom']) },
		routing: body('zoom_credentials.account_id'),
	},
	{
		displayName: 'Zoom Client ID',
		name: 'zoomClientId',
		description: "The app's Client ID",
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: show(['connectZoom']) },
		routing: body('zoom_credentials.client_id'),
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
		routing: body('zoom_credentials.client_secret'),
	},

	// Integration feeds
	...(['disconnectIntegrationFeed', 'getIntegrationFeed'] as const).map(
		(operation): INodeProperties => ({
			displayName: 'Integration Key',
			name: 'settingsKey',
			description:
				"The add-on integration's settings key. FluentBooking Pro 2.6.0 itself registers none, so this is for add-ons that do.",
			type: 'string',
			default: '',
			required: true,
			displayOptions: { show: show([operation]) },
			routing: {
				send: {
					type: operation === 'getIntegrationFeed' ? 'query' : 'body',
					property: 'settings_key',
				},
			},
		}),
	),
];
