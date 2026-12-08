import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
	PostReceiveAction,
	PreSendAction,
} from 'n8n-workflow';
import { jsonToBody } from '../../shared/fluentbooking';
import { operationRouting } from '../../shared/routing';

/**
 * Site-wide FluentBooking settings (Settings screen), the add-on modules, the
 * MCP server switch and the global settings of calendar and video integrations.
 */

const resource = 'setting';
const show = (operation: string[]) => ({ resource: [resource], operation });
const body = (property: string) => ({ send: { type: 'body' as const, property } });

/** `GlobalModules::getAllModules()` in free 2.6.0. */
const MODULE_OPTIONS = [
	{ name: 'Fluent Forms', value: 'fluentform' },
	{ name: 'FluentBoards', value: 'fluentboards' },
	{ name: 'FluentCart', value: 'fluent-cart' },
	{ name: 'FluentCRM', value: 'fluentcrm' },
	{ name: 'FluentSMTP', value: 'fluentsmtp' },
	{ name: 'WooCommerce', value: 'woo' },
];

const EMAILING_DEFAULTS = {
	from_name: '',
	from_email: '',
	reply_to_name: '',
	reply_to_email: '',
	use_host_name: '',
	use_host_email_on_reply: '',
	attach_ics_on_confirmation: '',
	email_footer: '',
};

const ADMINISTRATION_DEFAULTS = {
	admin_email: '{{wp.admin_email}}',
	summary_notification: 'no',
	notification_frequency: 'daily',
	notification_day: 'mon',
	start_day: 'sun',
	auto_cancel_timing: '10',
	auto_complete_timing: '60',
	default_country: '',
};

/** postReceive: drops the lists the Settings screen uses to draw its form. */
const withoutFormLists: PostReceiveAction = async function (
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	return items.map((item) => {
		const json: IDataObject = { ...item.json };
		delete json.emailingFields;
		delete json.all_countries;
		delete json.all_currencies;
		return { ...item, json };
	});
};

/** preSend: the route replaces the whole module list, so every module is sent, yes or no. */
const modulesToBody: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const enabled = this.getNodeParameter('enabledModules', []) as string[];
	const settings: IDataObject = {};
	for (const { value } of MODULE_OPTIONS) settings[value] = enabled.includes(value) ? 'yes' : 'no';
	return { ...requestOptions, body: { ...((requestOptions.body as IDataObject) ?? {}), settings } };
};

export const settingOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [
		{
			name: 'Activate License',
			value: 'activateLicense',
			action: 'Activate license',
			description:
				"Requires FluentBooking Pro. Activate FluentBooking Pro on this site with a license key. Uses one of the license's site activations.",
			routing: operationRouting({ method: 'POST', path: '/settings/license', pro: true }),
		},
		{
			name: 'Deactivate License',
			value: 'deactivateLicense',
			action: 'Deactivate license',
			description:
				"Requires FluentBooking Pro. Deactivate the site's license key, which frees its site activation. Pro features stop updating.",
			routing: operationRouting({ method: 'DELETE', path: '/settings/license', pro: true }),
		},
		{
			name: 'Get General',
			value: 'getGeneral',
			action: 'Get general settings',
			description: 'Retrieve the email, administration, payment, time format and theme settings',
			routing: operationRouting({
				method: 'GET',
				path: '/settings/general',
				postReceive: [withoutFormLists],
			}),
		},
		{
			name: 'Get Integration Settings',
			value: 'getIntegration',
			action: 'Get integration settings',
			description:
				'Retrieve the site-wide settings of a calendar or video integration, such as Google Calendar. Fails when the site has none with that key (free FluentBooking has none).',
			routing: operationRouting({ method: 'GET', path: '/integrations' }),
		},
		{
			name: 'Get License',
			value: 'getLicense',
			action: 'Get license',
			description:
				"Requires FluentBooking Pro. Get the license status, expiry date and masked key. Checks with the license server.",
			routing: operationRouting({ method: 'GET', path: '/settings/license', pro: true }),
		},
		{
			name: 'Get MCP Settings',
			value: 'getMcp',
			action: 'Get MCP settings',
			description: "Retrieve whether FluentBooking's MCP server for AI agents is on, and its toolsets",
			routing: operationRouting({ method: 'GET', path: '/settings/mcp' }),
		},
		{
			name: 'Get Menu',
			value: 'getMenu',
			action: 'Get settings menu',
			description: 'List the sections of the Settings screen and which are available',
			routing: operationRouting({ method: 'GET', path: '/settings/menu', rootProperty: 'menu_items' }),
		},
		{
			name: 'Get Modules',
			value: 'getModules',
			action: 'Get modules',
			description: 'List the add-on modules (FluentCRM, FluentCart, WooCommerce and more) and which are on',
			routing: operationRouting({ method: 'GET', path: '/settings/global-modules' }),
		},
		{
			name: 'Get Pages',
			value: 'getPages',
			action: 'Get pages',
			description: "List the site's published pages, for page settings",
			routing: operationRouting({ method: 'GET', path: '/settings/pages', rootProperty: 'pages' }),
		},
		{
			name: 'Get Spam Protection',
			value: 'getSpamProtection',
			action: 'Get spam protection',
			description:
				"Requires FluentBooking Pro. Get the captcha settings of booking forms (Google reCAPTCHA or Cloudflare Turnstile).",
			routing: operationRouting({ method: 'GET', path: '/settings/spam-protection', pro: true }),
		},
		{
			name: 'Get Team Members',
			value: 'getTeamMembers',
			action: 'Get team members',
			description:
				"Requires FluentBooking Pro. List the hosts and other users with FluentBooking access, with their permissions.",
			routing: operationRouting({ method: 'GET', path: '/settings/team', pro: true, rootProperty: 'members' }),
		},
		{
			name: 'Install MCP Adapter',
			value: 'installMcpAdapter',
			action: 'Install MCP adapter',
			description: 'Install FluentHub, which lets AI agents reach the MCP server, where the site allows it',
			routing: operationRouting({ method: 'POST', path: '/settings/mcp/install-adapter' }),
		},
		{
			name: 'Install Plugin',
			value: 'installPlugin',
			action: 'Install plugin',
			description: 'Install and activate a companion plugin from WordPress.org',
			routing: operationRouting({ method: 'POST', path: '/settings/install-plugin' }),
		},
		{
			name: 'Remove Team Member',
			value: 'removeTeamMember',
			action: 'Remove team member',
			description:
				"Requires FluentBooking Pro. Remove a user's FluentBooking permissions. Their calendar, if any, stays.",
			routing: operationRouting({ method: 'DELETE', path: '/settings/team/{userId}', pro: true, deleted: true }),
		},
		{
			name: 'Update Add-on Settings',
			value: 'updateAddons',
			action: 'Update add on settings',
			description:
				'Requires FluentBooking Pro. Save the add-on settings (frontend portal, coupons), given as JSON. Add-ons left out keep their settings.',
			routing: operationRouting({
				method: 'POST',
				path: '/settings/addons-settings',
				preSend: [jsonToBody('addonSettings', 'Settings', 'settings')],
			}),
		},
		{
			name: 'Update General',
			value: 'updateGeneral',
			action: 'Update general settings',
			description:
				"Replace the email and administration settings and the time format. Start from 'Get General'.",
			routing: operationRouting({
				method: 'POST',
				path: '/settings/general',
				preSend: [
					jsonToBody('emailing', 'Emailing', 'emailing'),
					jsonToBody('administration', 'Administration', 'administration'),
				],
			}),
		},
		{
			name: 'Update Integration Settings',
			value: 'updateIntegration',
			action: 'Update integration settings',
			description: 'Save the site-wide settings of a calendar or video integration (Pro integrations)',
			routing: operationRouting({
				method: 'POST',
				path: '/integrations',
				preSend: [jsonToBody('integrationSettings', 'Settings', 'settings')],
			}),
		},
		{
			name: 'Update MCP Settings',
			value: 'updateMcp',
			action: 'Update MCP settings',
			description: "Turn FluentBooking's MCP server for AI agents on or off and choose its toolsets",
			routing: operationRouting({ method: 'POST', path: '/settings/mcp' }),
		},
		{
			name: 'Update Modules',
			value: 'updateModules',
			action: 'Update modules',
			description: 'Choose which add-on modules are on. Modules left out are turned off.',
			routing: operationRouting({
				method: 'POST',
				path: '/settings/global-modules',
				preSend: [modulesToBody],
			}),
		},
		{
			name: 'Update Payment Settings',
			value: 'updatePayment',
			action: 'Update payment settings',
			description: 'Set the currency and its format, and whether payments are on',
			routing: operationRouting({ method: 'POST', path: '/settings/payment' }),
		},
		{
			name: 'Update Spam Protection',
			value: 'updateSpamProtection',
			action: 'Update spam protection',
			description:
				"Requires FluentBooking Pro. Save the captcha settings of booking forms. Keys left out keep their stored values.",
			routing: operationRouting({ method: 'POST', path: '/settings/spam-protection', pro: true, preSend: [jsonToBody('spamProtectionSettings', 'Settings', 'settings')] }),
		},
		{
			name: 'Update Team Member',
			value: 'updateTeamMember',
			action: 'Update team member',
			description:
				"Requires FluentBooking Pro. Give a user FluentBooking permissions, or replace theirs. Adds the user to the team if needed.",
			routing: operationRouting({ method: 'POST', path: '/settings/team', pro: true }),
		},
		{
			name: 'Update Theme',
			value: 'updateTheme',
			action: 'Update theme',
			description: 'Set the colour theme of the FluentBooking admin screens',
			routing: operationRouting({ method: 'POST', path: '/settings/theme' }),
		},
		{
			name: 'Update Usage Sharing',
			value: 'updateOptin',
			action: 'Update usage sharing',
			description:
				'Choose whether the site shares anonymous usage data with the FluentBooking team, and optionally subscribe an email to their newsletter',
			routing: operationRouting({ method: 'POST', path: '/settings/optin' }),
		},
		{
			name: 'Verify Spam Protection Keys',
			value: 'verifySpamProtectionKeys',
			action: 'Verify spam protection keys',
			description:
				"Requires FluentBooking Pro. Check captcha keys with the provider, using a token the captcha widget made with the site key.",
			routing: operationRouting({ method: 'POST', path: '/settings/spam-protection/verify-keys', pro: true, preSend: [jsonToBody('captchaKeys', 'Keys', 'settings')] }),
		},
	],
	default: 'getGeneral',
};

export const settingFields: INodeProperties[] = [
	// Update General
	{
		displayName: 'Emailing',
		name: 'emailing',
		description:
			"Every email setting as JSON ('emailing' from 'Get General'). Keys: from_name, from_email, reply_to_name, reply_to_email, use_host_name, use_host_email_on_reply, attach_ics_on_confirmation (yes or empty), email_footer.",
		type: 'json',
		default: JSON.stringify(EMAILING_DEFAULTS, null, 2),
		displayOptions: { show: show(['updateGeneral']) },
	},
	{
		displayName: 'Administration',
		name: 'administration',
		description: 'Every administration setting as JSON (\'administration\' from \'Get General\'): admin_email, summary_notification, notification_frequency, notification_day, start_day, auto_cancel_timing, auto_complete_timing, default_country',
		type: 'json',
		default: JSON.stringify(ADMINISTRATION_DEFAULTS, null, 2),
		displayOptions: { show: show(['updateGeneral']) },
	},
	{
		displayName: 'Time Format',
		name: 'timeFormat',
		type: 'options',
		options: [
			{ name: '12-Hour', value: '12' },
			{ name: '24-Hour', value: '24' },
		],
		default: '12',
		displayOptions: { show: show(['updateGeneral']) },
		routing: body('timeFormat'),
	},

	// Update Payment Settings
	{
		displayName: 'Currency',
		name: 'currency',
		description: 'The ISO 4217 currency code',
		type: 'string',
		default: 'USD',
		placeholder: 'e.g. EUR',
		displayOptions: { show: show(['updatePayment']) },
		routing: body('payments.currency'),
	},
	{
		displayName: 'Payments Enabled',
		name: 'paymentsActive',
		description: 'Whether event types can take payments',
		type: 'boolean',
		default: false,
		displayOptions: { show: show(['updatePayment']) },
		routing: {
			send: { type: 'body', property: 'payments.is_active', value: '={{ $value ? "yes" : "no" }}' },
		},
	},
	{
		displayName: 'Number Format',
		name: 'numberFormat',
		type: 'options',
		options: [
			{ name: 'Comma Separated (1,234.56)', value: 'comma_separated' },
			{ name: 'Dot Separated (1.234,56)', value: 'dot_separated' },
		],
		default: 'comma_separated',
		displayOptions: { show: show(['updatePayment']) },
		routing: body('payments.number_format'),
	},
	{
		displayName: 'Currency Sign Position',
		name: 'currencyPosition',
		type: 'options',
		options: [
			{ name: 'Left ($100)', value: 'left' },
			{ name: 'Left With Space ($ 100)', value: 'left_space' },
			{ name: 'Right (100$)', value: 'right' },
			{ name: 'Right With Space (100 $)', value: 'right_space' },
		],
		default: 'left',
		displayOptions: { show: show(['updatePayment']) },
		routing: body('payments.currency_position'),
	},

	// Update Theme
	{
		displayName: 'Theme',
		name: 'theme',
		type: 'options',
		options: [
			{ name: 'Dark', value: 'dark' },
			{ name: 'Light', value: 'light' },
			{ name: 'System Default', value: 'system-default' },
		],
		default: 'system-default',
		displayOptions: { show: show(['updateTheme']) },
		routing: body('theme'),
	},

	// Update Modules
	{
		displayName: 'Enabled Modules',
		name: 'enabledModules',
		description: 'The modules to turn on; all others are turned off',
		type: 'multiOptions',
		options: MODULE_OPTIONS,
		default: [],
		displayOptions: { show: show(['updateModules']) },
	},

	// Install Plugin
	{
		displayName: 'Plugin',
		name: 'pluginId',
		type: 'options',
		options: [
			{ name: 'Fluent Forms', value: 'fluentform' },
			{ name: 'FluentBoards', value: 'fluent-boards' },
			{ name: 'FluentBooking', value: 'fluent-booking' },
			{ name: 'FluentCart', value: 'fluent-cart' },
			{ name: 'FluentCRM', value: 'fluent-crm' },
			{ name: 'FluentSMTP', value: 'fluent-smtp' },
		],
		default: 'fluent-smtp',
		displayOptions: { show: show(['installPlugin']) },
		routing: body('plugin_id'),
	},

	// Usage sharing
	{
		displayName: 'Share Usage Data',
		name: 'shareStats',
		description: 'Whether to share anonymous usage data',
		type: 'boolean',
		default: false,
		displayOptions: { show: show(['updateOptin']) },
		routing: {
			send: { type: 'body', property: 'share_stats', value: '={{ $value ? "yes" : "no" }}' },
		},
	},
	{
		displayName: 'Options',
		name: 'optinOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: show(['updateOptin']) },
		options: [
			{
				displayName: 'Newsletter Email',
				name: 'optinEmail',
				description: "Subscribe this address to the FluentBooking team's newsletter",
				type: 'string',
				placeholder: 'e.g. name@email.com',
				default: '',
				routing: body('optin_email'),
			},
			{
				displayName: 'Newsletter Name',
				name: 'optinName',
				description: 'The name to subscribe with',
				type: 'string',
				default: '',
				routing: body('optin_name'),
			},
			{
				displayName: 'Dismiss Prompt',
				name: 'dismiss',
				description: 'Whether to hide the usage-sharing prompt in the admin for a while',
				type: 'boolean',
				default: false,
				routing: {
					send: { type: 'body', property: 'dismiss', value: '={{ $value ? "yes" : undefined }}' },
				},
			},
		],
	},

	// MCP
	{
		displayName: 'MCP Server Enabled',
		name: 'mcpEnabled',
		description: 'Whether AI agents can use the MCP server',
		type: 'boolean',
		default: false,
		displayOptions: { show: show(['updateMcp']) },
		routing: body('settings.enabled'),
	},
	{
		displayName: 'Toolsets',
		name: 'mcpToolsets',
		description: "The toolsets agents get. 'Core' is always on.",
		type: 'multiOptions',
		options: [
			{ name: 'Core', value: 'core' },
			{ name: 'Payments', value: 'payments' },
			{ name: 'Scheduling Setup', value: 'scheduling' },
		],
		default: ['core'],
		displayOptions: { show: show(['updateMcp']) },
		routing: body('settings.toolsets'),
	},

	// Integration settings
	{
		displayName: 'Integration Key',
		name: 'settingsKey',
		description: 'The integration, by its FluentBooking key',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. google',
		displayOptions: { show: show(['getIntegration', 'updateIntegration']) },
		routing: { send: { type: 'query', property: 'settings_key' } },
	},
	{
		displayName: 'Settings',
		name: 'integrationSettings',
		description: "The integration's settings as JSON, in the shape 'Get Integration Settings' returns",
		type: 'json',
		default: '{}',
		required: true,
		displayOptions: { show: show(['updateIntegration']) },
	},

	// Add-ons
	{
		displayName: 'Settings',
		name: 'addonSettings',
		description: "The add-on settings as JSON, as 'Get Modules' returns them in 'featureModules'",
		type: 'json',
		default: '{}',
		required: true,
		displayOptions: { show: show(['updateAddons']) },
	},
	// Pro: license
	{
		displayName: 'License Key',
		name: 'licenseKey',
		description: 'The FluentBooking Pro license key from your WPManageNinja account',
		type: 'string',
		typeOptions: { password: true },
		default: '',
		required: true,
		displayOptions: { show: show(['activateLicense']) },
		routing: body('license_key'),
	},

	// Pro: team
	{
		displayName: 'User ID',
		name: 'userId',
		description: "The member's WordPress user ID ('ID' from 'Get Team Members' or Host: Search Users)",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['removeTeamMember']) },
	},
	{
		displayName: 'User ID',
		name: 'userId',
		description: "The member's WordPress user ID ('ID' from 'Get Team Members' or Host: Search Users)",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['updateTeamMember']) },
		routing: body('user_id'),
	},
	{
		displayName: 'Permissions',
		name: 'permissions',
		description:
			"What the user may do. 'Manage Own Calendar' is always added. Administrators' permissions can't be changed.",
		type: 'multiOptions',
		options: [
			{ name: 'Invite and Manage Team Members', value: 'invite_team_members' },
			{ name: 'Manage All Availabilities', value: 'manage_other_availabilities' },
			{ name: 'Manage All Data and Settings', value: 'manage_all_data' },
			{ name: 'Manage Other Calendars', value: 'manage_other_calendars' },
			{ name: 'Manage Own Calendar', value: 'manage_own_calendar' },
			{ name: 'Read All Bookings', value: 'read_all_bookings' },
			{ name: 'Read and Use All Availabilities', value: 'read_and_use_other_availabilities' },
			{ name: 'Read and Write All Bookings', value: 'manage_all_bookings' },
			{ name: 'Read Other Calendars', value: 'read_other_calendars' },
		],
		default: ['manage_own_calendar'],
		required: true,
		displayOptions: { show: show(['updateTeamMember']) },
		routing: body('permissions'),
	},

	// Pro: spam protection
	{
		displayName: 'Settings',
		name: 'spamProtectionSettings',
		description:
			"The captcha settings as JSON, in the shape 'Get Spam Protection' returns: enabled and skip_logged_in (yes/no), provider (recaptcha or turnstile) and providers with each provider's keys. Turning it on needs the chosen provider's site and secret keys.",
		type: 'json',
		default:
			'{\n  "enabled": "yes",\n  "provider": "turnstile",\n  "skip_logged_in": "no",\n  "providers": {\n    "turnstile": { "site_key": "", "secret_key": "" }\n  }\n}',
		required: true,
		displayOptions: { show: show(['updateSpamProtection']) },
	},
	{
		displayName: 'Provider',
		name: 'captchaProvider',
		description: 'The captcha service whose keys to check',
		type: 'options',
		options: [
			{ name: 'Cloudflare Turnstile', value: 'turnstile' },
			{ name: 'Google reCAPTCHA', value: 'recaptcha' },
		],
		default: 'turnstile',
		displayOptions: { show: show(['verifySpamProtectionKeys']) },
		routing: body('provider'),
	},
	{
		displayName: 'Keys',
		name: 'captchaKeys',
		description:
			"The provider's keys as JSON, in the shape of its entry under providers in 'Get Spam Protection'. Keys left out use the stored ones.",
		type: 'json',
		default: '{\n  "site_key": "",\n  "secret_key": ""\n}',
		required: true,
		displayOptions: { show: show(['verifySpamProtectionKeys']) },
	},
	{
		displayName: 'Token',
		name: 'captchaToken',
		description: 'A response token the captcha widget made with the site key, which the provider checks with the secret key',
		type: 'string',
		typeOptions: { password: true },
		default: '',
		required: true,
		displayOptions: { show: show(['verifySpamProtectionKeys']) },
		routing: body('token'),
	},
];
