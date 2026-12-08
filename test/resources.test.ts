import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { Fluentbooking } from '../nodes/Fluentbooking/Fluentbooking.node';

const properties = new Fluentbooking().description.properties;

/** Every property (collection options included) shown for a resource and operation. */
function fieldsFor(resource: string, operation: string): INodeProperties[] {
	return properties
		.filter((property) => {
			const show = property.displayOptions?.show;
			return (
				property.name !== 'operation' &&
				show?.resource?.includes(resource) &&
				show?.operation?.includes(operation)
			);
		})
		.flatMap((property) => [
			property,
			...((property.options ?? []) as INodeProperties[]).filter(
				(option) => typeof option === 'object' && 'type' in option,
			),
		]);
}

function sendOf(resource: string, operation: string, name: string) {
	const field = fieldsFor(resource, operation).find((property) => property.name === name);
	expect(field, `${resource}.${operation} has '${name}'`).toBeDefined();
	return field?.routing?.send;
}

function request(resource: string, operation: string) {
	const ops = properties.find(
		(property) =>
			property.name === 'operation' && property.displayOptions?.show?.resource?.[0] === resource,
	);
	const option = (ops?.options as INodePropertyOptions[]).find((o) => o.value === operation);
	return option?.routing?.request;
}

describe('requests (verified on FluentBooking 2.6.0, 2026-12-05)', () => {
	it.each([
		['calendar', 'create', 'POST', '/calendars'],
		['calendar', 'update', 'POST', '/calendars/{calendarId}'],
		['calendar', 'checkSlug', 'POST', '/calendars/check-slug'],
		['calendar', 'getLocationFields', 'GET', '/calendars/location-fields'],
		['calendar', 'getEventSchema', 'GET', '/calendars/{calendarId}/event-schema'],
		['calendar', 'getSharingSettings', 'GET', '/calendars/{calendarId}/sharing-settings'],
		['calendar', 'updateSharingSettings', 'POST', '/calendars/{calendarId}/sharing-settings'],
		['calendar', 'reorderEventTypes', 'POST', '/calendars/{calendarId}/event-order'],
		['eventType', 'getAll', 'GET', '/calendars/{calendarId}'],
		['eventType', 'getAvailableTimes', 'GET', '/bookings/slots/{eventId}'],
		['eventType', 'update', 'POST', '/calendars/{calendarId}/events/{eventId}/details'],
		['eventType', 'changeStatus', 'PUT', '/calendars/{calendarId}/events/{eventId}'],
		['eventType', 'getById', 'GET', '/events/{eventId}'],
		['eventType', 'getAvailabilityOptions', 'GET', '/calendars/{calendarId}/events/{eventId}/availability'],
		['eventType', 'setLimits', 'POST', '/calendars/{calendarId}/events/{eventId}/limits'],
		['eventType', 'getNotifications', 'GET', '/calendars/{calendarId}/events/{eventId}/email-notifications'],
		['eventType', 'updateNotifications', 'POST', '/calendars/{calendarId}/events/{eventId}/email-notifications'],
		['eventType', 'copyNotifications', 'POST', '/calendars/{calendarId}/events/{eventId}/email-notifications/clone'],
		['eventType', 'getBookingFields', 'GET', '/calendars/{calendarId}/events/{eventId}/booking-fields'],
		['eventType', 'updateBookingFields', 'POST', '/calendars/{calendarId}/events/{eventId}/booking-fields'],
		['eventType', 'getPaymentSettings', 'GET', '/calendars/{calendarId}/events/{eventId}/payment-settings'],
		['eventTypeIntegration', 'getAll', 'GET', '/calendars/{calendarId}/events/{eventId}/integrations'],
		['eventTypeIntegration', 'get', 'GET', '/calendars/{calendarId}/events/{eventId}/integrations/{integrationId}'],
		['eventTypeIntegration', 'getTemplate', 'GET', '/calendars/{calendarId}/events/{eventId}/integrations/{integrationId}'],
		['eventTypeIntegration', 'create', 'POST', '/calendars/{calendarId}/events/{eventId}/integrations/{integrationId}'],
		['eventTypeIntegration', 'update', 'POST', '/calendars/{calendarId}/events/{eventId}/integrations/{integrationId}'],
		['eventTypeIntegration', 'changeStatus', 'POST', '/calendars/{calendarId}/events/{eventId}/integrations/{integrationId}'],
		['eventTypeIntegration', 'delete', 'DELETE', '/calendars/{calendarId}/events/{eventId}/integrations/{integrationId}'],
		['eventTypeIntegration', 'copy', 'POST', '/calendars/{calendarId}/events/{eventId}/integrations/clone'],
		['eventTypeIntegration', 'getMergeFields', 'GET', '/calendars/{calendarId}/events/{eventId}/integrations/{integrationId}/merge-fields'],
		['eventTypeIntegration', 'getConfigFieldOptions', 'GET', '/calendars/{calendarId}/events/{eventId}/integrations/{integrationId}/config-field-options'],
		['eventTypeIntegration', 'createCrmTaxonomy', 'POST', '/calendars/{calendarId}/events/{eventId}/integrations/{integrationId}/crm-taxonomy'],
		['booking', 'export', 'GET', '/schedules/export'],
		['booking', 'getDetails', 'GET', '/schedules/{bookingId}/meta-info'],
		['booking', 'getMine', 'GET', '/bookings'],
		['booking', 'getRescheduleTimes', 'GET', '/bookings/reschedule/{eventId}/{bookingId}/slots'],
		['booking', 'getGroupAttendees', 'GET', '/schedules/group-bookings/{groupId}/attendees'],
		['booking', 'getCrmContact', 'GET', '/schedules/{bookingId}/crm-contact'],
		['booking', 'getCrmOptions', 'GET', '/schedules/{bookingId}/crm-options'],
		['booking', 'getCrmPrefill', 'GET', '/schedules/crm-contact-prefill'],
		['booking', 'searchCrmContacts', 'GET', '/schedules/crm-contact-search'],
		['booking', 'updateCrmTags', 'POST', '/schedules/{bookingId}/crm-contact/tags'],
		['booking', 'updateCrmLists', 'POST', '/schedules/{bookingId}/crm-contact/lists'],
		['eventType', 'getBookingPage', 'GET', '/bookings/event/{eventId}'],
		['booking', 'create', 'POST', '/bookings/create/{eventId}'],
		['booking', 'changeStatus', 'PUT', '/schedules/{bookingId}'],
		['booking', 'reschedule', 'POST', '/bookings/reschedule/{eventId}/{bookingId}'],
		['availabilitySchedule', 'update', 'POST', '/availability/{scheduleId}'],
		['availabilitySchedule', 'rename', 'POST', '/availability/{scheduleId}/update-title'],
		['host', 'getAll', 'GET', '/admin/all-hosts'],
		['report', 'getOverview', 'GET', '/reports'],
		['setting', 'getGeneral', 'GET', '/settings/general'],
		['setting', 'updateGeneral', 'POST', '/settings/general'],
		['setting', 'updatePayment', 'POST', '/settings/payment'],
		['setting', 'updateTheme', 'POST', '/settings/theme'],
		['setting', 'getMenu', 'GET', '/settings/menu'],
		['setting', 'getModules', 'GET', '/settings/global-modules'],
		['setting', 'updateModules', 'POST', '/settings/global-modules'],
		['setting', 'getPages', 'GET', '/settings/pages'],
		['setting', 'updateAddons', 'POST', '/settings/addons-settings'],
		['setting', 'installPlugin', 'POST', '/settings/install-plugin'],
		['setting', 'updateOptin', 'POST', '/settings/optin'],
		['setting', 'getMcp', 'GET', '/settings/mcp'],
		['setting', 'updateMcp', 'POST', '/settings/mcp'],
		['setting', 'installMcpAdapter', 'POST', '/settings/mcp/install-adapter'],
		['setting', 'getIntegration', 'GET', '/integrations'],
		['setting', 'updateIntegration', 'POST', '/integrations'],
		['host', 'getOthers', 'GET', '/admin/other-hosts'],
		['host', 'searchUsers', 'GET', '/admin/remaining-hosts'],
		['availabilitySchedule', 'getUsages', 'GET', '/availability/{scheduleId}/usages'],
		['report', 'getActivities', 'GET', '/reports/activities'],
		['report', 'getGraph', 'GET', '/reports/graph-reports'],
	])('%s.%s → %s %s', (resource, operation, method, url) => {
		expect(request(resource, operation)).toMatchObject({ method, url });
	});
});

describe('body and query mapping uses FluentBooking field names', () => {
	it.each([
		['calendar', 'create', 'authorTimezone', 'body', 'calendar.author_timezone'],
		['calendar', 'create', 'firstEventTitle', 'body', 'calendar.slot.title'],
		['calendar', 'create', 'userId', 'body', 'calendar.user_id'],
		['calendar', 'getAll', 'search', 'query', 'query[search]'],
		['calendar', 'checkSlug', 'slug', 'body', 'slug'],
		['calendar', 'getLocationFields', 'eventType', 'query', 'event_type'],
		['calendar', 'getLocationFields', 'userId', 'query', 'user_id'],
		['calendar', 'getLocationFields', 'teamMembers', 'query', 'team_members'],
		['calendar', 'getSharingSettings', 'eventId', 'query', 'event_id'],
		['calendar', 'updateSharingSettings', 'landingPageEnabled', 'body', 'landing_page_settings.enabled'],
		['calendar', 'updateSharingSettings', 'showType', 'body', 'landing_page_settings.show_type'],
		['calendar', 'updateSharingSettings', 'enabledSlots', 'body', 'landing_page_settings.enabled_slots'],
		['calendar', 'reorderEventTypes', 'eventOrder', 'body', 'event_order'],
		['eventType', 'changeStatus', 'eventStatus', 'body', 'status'],
		['eventType', 'copyNotifications', 'fromEventId', 'body', 'from_event_id'],
		['eventType', 'getNotifications', 'smartCodes', 'query', 'with[]'],
		['eventTypeIntegration', 'get', 'integrationName', 'query', 'integration_name'],
		['eventTypeIntegration', 'create', 'integrationName', 'body', 'integration_name'],
		['eventTypeIntegration', 'changeStatus', 'feedEnabled', 'body', 'status'],
		['eventTypeIntegration', 'copy', 'fromEventId', 'body', 'from_event_id'],
		['eventTypeIntegration', 'getMergeFields', 'listId', 'query', 'list_id'],
		['eventTypeIntegration', 'getConfigFieldOptions', 'currentSettings', 'query', 'settings'],
		['eventTypeIntegration', 'createCrmTaxonomy', 'taxonomyType', 'body', 'type'],
		['eventTypeIntegration', 'createCrmTaxonomy', 'taxonomyTitle', 'body', 'title'],
		['booking', 'export', 'period', 'query', 'filters[period]'],
		['booking', 'getMine', 'myPeriod', 'query', 'period'],
		['booking', 'getMine', 'limit', 'query', 'per_page'],
		['booking', 'getMine', 'myCalendarIds', 'query', 'calendar_ids'],
		['booking', 'getRescheduleTimes', 'timesTimezone', 'query', 'timezone'],
		['booking', 'getRescheduleTimes', 'startDate', 'query', 'start_date'],
		['booking', 'getGroupAttendees', 'attendeeSearch', 'query', 'search'],
		['booking', 'getCrmPrefill', 'crmContactId', 'query', 'contact_id'],
		['booking', 'searchCrmContacts', 'crmSearch', 'query', 'search'],
		['booking', 'getCrmOptions', 'crmOptionType', 'query', 'type'],
		['booking', 'updateCrmTags', 'crmTagIds', 'body', 'tag_ids'],
		['booking', 'updateCrmLists', 'crmListIds', 'body', 'list_ids'],
		['booking', 'create', 'attendeeName', 'body', 'name'],
		['booking', 'create', 'attendeeEmail', 'body', 'email'],
		['booking', 'changeStatus', 'bookingStatus', 'body', 'value'],
		['booking', 'getAll', 'period', 'query', 'filters[period]'],
		['availabilitySchedule', 'create', 'scheduleTitle', 'body', 'title'],
		['availabilitySchedule', 'create', 'scheduleTimezone', 'body', 'timezone'],
		['availabilitySchedule', 'update', 'hoursTimezone', 'body', 'schedule.settings.timezone'],
		['availabilitySchedule', 'getAll', 'hostId', 'query', 'filters[author]'],
		['report', 'getOverview', 'startTime', 'query', 'startTime'],
		['setting', 'updateGeneral', 'timeFormat', 'body', 'timeFormat'],
		['setting', 'updatePayment', 'currency', 'body', 'payments.currency'],
		['setting', 'updatePayment', 'paymentsActive', 'body', 'payments.is_active'],
		['setting', 'updatePayment', 'numberFormat', 'body', 'payments.number_format'],
		['setting', 'updatePayment', 'currencyPosition', 'body', 'payments.currency_position'],
		['setting', 'updateTheme', 'theme', 'body', 'theme'],
		['setting', 'installPlugin', 'pluginId', 'body', 'plugin_id'],
		['setting', 'updateOptin', 'shareStats', 'body', 'share_stats'],
		['setting', 'updateOptin', 'optinEmail', 'body', 'optin_email'],
		['setting', 'updateMcp', 'mcpEnabled', 'body', 'settings.enabled'],
		['setting', 'updateMcp', 'mcpToolsets', 'body', 'settings.toolsets'],
		['setting', 'getIntegration', 'settingsKey', 'query', 'settings_key'],
		['host', 'searchUsers', 'search', 'query', 'search'],
		['report', 'getGraph', 'graphFrom', 'query', 'date_range[0]'],
		['report', 'getGraph', 'graphTo', 'query', 'date_range[1]'],
	])('%s.%s %s → %s %s', (resource, operation, name, type, property) => {
		expect(sendOf(resource, operation, name)).toMatchObject({ type, property });
	});
});

describe('event type integrations', () => {
	it('saves and reads a new feed through feed ID 0', () => {
		for (const operation of ['create', 'getTemplate']) {
			const id = fieldsFor('eventTypeIntegration', operation).find((p) => p.name === 'integrationId');
			expect(id).toMatchObject({ type: 'hidden', default: 0 });
		}
	});
});

describe('Pro requests (from FluentBooking Pro 2.6.0 source, 2026-12-08)', () => {
	it.each([
		['bookingNote', 'getAll', 'GET', '/schedules/{bookingId}/notes'],
		['bookingNote', 'create', 'POST', '/schedules/{bookingId}/notes'],
		['bookingNote', 'update', 'PUT', '/schedules/{bookingId}/notes/{noteId}'],
		['bookingNote', 'delete', 'DELETE', '/schedules/{bookingId}/notes/{noteId}'],
		['booking', 'updateTransaction', 'PUT', '/schedules/{bookingId}/transactions/{transactionId}'],
		['eventType', 'setHosts', 'POST', '/calendars/{calendarId}/events/{eventId}/assignments'],
		['eventType', 'setAdvancedSettings', 'POST', '/calendars/{calendarId}/events/{eventId}/advanced-settings'],
		['eventType', 'setRecurrence', 'POST', '/calendars/{calendarId}/events/{eventId}/recurring-settings'],
		['eventType', 'getOneOffTimes', 'GET', '/calendars/{calendarId}/events/{eventId}/event-available-slots'],
		['eventType', 'setOneOffTimes', 'POST', '/calendars/{calendarId}/events/{eventId}/event-availability'],
		['eventType', 'updatePaymentSettings', 'POST', '/calendars/{calendarId}/events/{eventId}/payment-settings'],
		['eventType', 'getSmsNotifications', 'GET', '/calendars/{calendarId}/events/{eventId}/sms-notifications'],
		['eventType', 'updateSmsNotifications', 'POST', '/calendars/{calendarId}/events/{eventId}/sms-notifications'],
		['eventType', 'copySmsNotifications', 'POST', '/calendars/{calendarId}/events/{eventId}/sms-notifications/clone'],
		['eventTypeWebhook', 'getAll', 'GET', '/calendars/{calendarId}/events/{eventId}/webhooks'],
		['eventTypeWebhook', 'create', 'POST', '/calendars/{calendarId}/events/{eventId}/webhooks'],
		['eventTypeWebhook', 'update', 'POST', '/calendars/{calendarId}/events/{eventId}/webhooks'],
		['eventTypeWebhook', 'copy', 'POST', '/calendars/{calendarId}/events/{eventId}/webhooks/clone'],
		['eventTypeWebhook', 'delete', 'DELETE', '/calendars/{calendarId}/events/{eventId}/webhooks/{webhookId}'],
		['calendarConnection', 'getRemoteCalendars', 'GET', '/calendars/{calendarId}/integrations/remote-calendars'],
		['calendarConnection', 'setConflictCalendars', 'POST', '/calendars/{calendarId}/integrations/remote-calendars/patch-conflicts'],
		['calendarConnection', 'updateConnectionSettings', 'POST', '/calendars/{calendarId}/integrations/remote-calendars/patch-settings'],
		['calendarConnection', 'setBookingCalendar', 'POST', '/calendars/{calendarId}/integrations/remote-calendars/sync-settings'],
		['calendarConnection', 'disconnectRemoteCalendar', 'POST', '/calendars/{calendarId}/integrations/remote-calendars/disconnect-calendar'],
		['calendarConnection', 'connectCalDav', 'POST', '/calendars/{calendarId}/integrations/remote-calendars/cal-dav-auth'],
		['calendarConnection', 'getZoomConnection', 'GET', '/calendars/{calendarId}/integrations/zoom-connection'],
		['calendarConnection', 'connectZoom', 'POST', '/calendars/{calendarId}/integrations/zoom-connection/add'],
		['calendarConnection', 'disconnectZoom', 'POST', '/calendars/{calendarId}/integrations/zoom-connection/disconnect'],
		['calendarConnection', 'getIntegrationFeed', 'GET', '/calendars/{calendarId}/integrations/general_integration_feed'],
		['calendarConnection', 'disconnectIntegrationFeed', 'POST', '/calendars/{calendarId}/integrations/general_integration_feed/disconnect'],
		['paymentMethod', 'getAll', 'GET', '/integrations/settings/payment-methods/all'],
		['paymentMethod', 'get', 'GET', '/integrations/settings/payment-methods'],
		['paymentMethod', 'getConnectInfo', 'GET', '/integrations/settings/payment-methods/connect/info'],
		['paymentMethod', 'getCurrencies', 'GET', '/integrations/settings/payment-methods/currencies'],
		['paymentMethod', 'update', 'POST', '/integrations/settings/payment-methods'],
		['paymentMethod', 'disconnect', 'POST', '/integrations/settings/payment-methods/disconnect'],
		['paymentMethod', 'getWooProducts', 'GET', '/integrations/options/woo-products'],
		['host', 'getIntegrationSettings', 'GET', '/integrations/{hostId}/settings'],
		['host', 'updateIntegrationSettings', 'POST', '/integrations/{hostId}/settings'],
		['host', 'disconnectIntegration', 'POST', '/integrations/{hostId}/disconnect'],
		['host', 'getIntegrationsMenu', 'GET', '/integrations/menu'],
		['host', 'getZoomUsers', 'GET', '/integrations/zoom/connected-users'],
		['host', 'connectZoom', 'POST', '/integrations/zoom/save-user-account'],
		['host', 'disconnectZoom', 'POST', '/integrations/zoom/disconnect'],
		['setting', 'getLicense', 'GET', '/settings/license'],
		['setting', 'activateLicense', 'POST', '/settings/license'],
		['setting', 'deactivateLicense', 'DELETE', '/settings/license'],
		['setting', 'getTeamMembers', 'GET', '/settings/team'],
		['setting', 'updateTeamMember', 'POST', '/settings/team'],
		['setting', 'removeTeamMember', 'DELETE', '/settings/team/{userId}'],
		['setting', 'getSpamProtection', 'GET', '/settings/spam-protection'],
		['setting', 'updateSpamProtection', 'POST', '/settings/spam-protection'],
		['setting', 'verifySpamProtectionKeys', 'POST', '/settings/spam-protection/verify-keys'],
		['coupon', 'getAll', 'GET', '/coupons'],
		['coupon', 'create', 'POST', '/coupons'],
		['coupon', 'get', 'GET', '/coupons/{couponId}'],
		['coupon', 'update', 'PUT', '/coupons/{couponId}'],
		['coupon', 'delete', 'DELETE', '/coupons/{couponId}'],
		['coupon', 'getForEventType', 'GET', '/coupons/event/{eventId}'],
	])('%s.%s is %s %s', (resource, operation, method, url) => {
		expect(request(resource, operation)).toMatchObject({ method, url });
	});

	it.each([
		['bookingNote', 'create', 'note', 'note'],
		['bookingNote', 'create', 'title', 'title'],
		['bookingNote', 'create', 'addToCrm', 'add_to_crm'],
		['bookingNote', 'update', 'note', 'note'],
		['booking', 'updateTransaction', 'transactionStatus', 'status'],
		['booking', 'updateTransaction', 'vendorChargeId', 'vendor_charge_id'],
		['booking', 'updateTransaction', 'transactionMeta', 'meta'],
		['eventType', 'setHosts', 'teamMembers', 'team_members'],
		['eventType', 'setHosts', 'organizerId', 'organizer_id'],
		['eventType', 'create', 'eventKind', 'event_type'],
		['eventType', 'create', 'createTeamMembers', 'settings.team_members'],
		['eventType', 'create', 'maxBookPerSlot', 'max_book_per_slot'],
		['eventType', 'create', 'isDisplaySpots', 'is_display_spots'],
		['eventType', 'setRecurrence', 'recurringEnabled', 'recurring_config.enabled'],
		['eventType', 'setRecurrence', 'recurringFrequency', 'recurring_config.frequency'],
		['eventType', 'setRecurrence', 'recurringInterval', 'recurring_config.interval'],
		['eventType', 'setRecurrence', 'recurringMaxCount', 'recurring_config.max_count'],
		['eventType', 'setRecurrence', 'recurringFixedCount', 'recurring_config.is_count_fixed'],
		['eventType', 'setOneOffTimes', 'oneOffTimes', 'available_times'],
		['eventType', 'setOneOffTimes', 'reserveTime', 'reserve_time'],
		['eventType', 'copySmsNotifications', 'fromEventId', 'from_event_id'],
		['eventTypeWebhook', 'copy', 'fromEventId', 'from_event_id'],
		['calendarConnection', 'setConflictCalendars', 'connectionId', 'meta_id'],
		['calendarConnection', 'setConflictCalendars', 'conflictCheckIds', 'conflict_check_ids'],
		['calendarConnection', 'disconnectRemoteCalendar', 'connectionId', 'meta_id'],
		['calendarConnection', 'updateConnectionSettings', 'connectionId', 'meta_id'],
		['calendarConnection', 'setBookingCalendar', 'remoteCalendarId', 'remote_calendar_config.id'],
		['calendarConnection', 'setBookingCalendar', 'provider', 'remote_calendar_config.driver'],
		['calendarConnection', 'connectCalDav', 'calDavProvider', 'driver_key'],
		['calendarConnection', 'connectCalDav', 'calDavUsername', 'settings.username'],
		['calendarConnection', 'connectCalDav', 'calDavPassword', 'settings.password'],
		['calendarConnection', 'connectZoom', 'zoomAccountId', 'zoom_credentials.account_id'],
		['calendarConnection', 'connectZoom', 'zoomClientId', 'zoom_credentials.client_id'],
		['calendarConnection', 'connectZoom', 'zoomClientSecret', 'zoom_credentials.client_secret'],
		['calendarConnection', 'disconnectIntegrationFeed', 'settingsKey', 'settings_key'],
		['paymentMethod', 'update', 'method', 'method'],
		['paymentMethod', 'disconnect', 'method', 'method'],
		['paymentMethod', 'disconnect', 'mode', 'mode'],
		['host', 'updateIntegrationSettings', 'settingsKey', 'settings_key'],
		['host', 'disconnectIntegration', 'settingsKey', 'settings_key'],
		['host', 'connectZoom', 'hostId', 'user_id'],
		['host', 'connectZoom', 'zoomAccountId', 'zoom_credentials.account_id'],
		['host', 'connectZoom', 'zoomClientId', 'zoom_credentials.client_id'],
		['host', 'connectZoom', 'zoomClientSecret', 'zoom_credentials.client_secret'],
		['host', 'disconnectZoom', 'zoomConnectionId', 'connected_id'],
		['setting', 'activateLicense', 'licenseKey', 'license_key'],
		['setting', 'updateTeamMember', 'userId', 'user_id'],
		['setting', 'updateTeamMember', 'permissions', 'permissions'],
		['setting', 'verifySpamProtectionKeys', 'captchaProvider', 'provider'],
		['setting', 'verifySpamProtectionKeys', 'captchaToken', 'token'],
		['coupon', 'create', 'couponCode', 'coupon.coupon_code'],
		['coupon', 'create', 'title', 'coupon.title'],
		['coupon', 'create', 'discount', 'coupon.discount'],
		['coupon', 'update', 'discountType', 'coupon.discount_type'],
		['coupon', 'create', 'allowedEventIds', 'coupon.allowed_event_ids'],
		['coupon', 'create', 'endDate', 'coupon.end_date'],
		['coupon', 'create', 'failedMessage', 'coupon.failed_message'],
		['coupon', 'update', 'usageCount', 'coupon.usage_count'],
		['coupon', 'update', 'stackable', 'coupon.stackable'],
	])('%s.%s sends %s as %s', (resource, operation, name, property) => {
		expect(sendOf(resource, operation, name)).toMatchObject({ type: 'body', property });
	});

	it('sends the integration key as a query parameter on Get Integration Feed', () => {
		expect(sendOf('calendarConnection', 'getIntegrationFeed', 'settingsKey')).toMatchObject({
			type: 'query',
			property: 'settings_key',
		});
	});

	it.each([
		['paymentMethod', 'get', 'method', 'method'],
		['paymentMethod', 'getConnectInfo', 'method', 'method'],
		['paymentMethod', 'getWooProducts', 'search', 'search'],
		['paymentMethod', 'getWooProducts', 'includeId', 'include_id'],
		['host', 'getIntegrationSettings', 'settingsKey', 'settings_key'],
	])('%s.%s sends %s as the %s query parameter', (resource, operation, name, property) => {
		expect(sendOf(resource, operation, name)).toMatchObject({ type: 'query', property });
	});

	it('does not send the connection ID by itself on Set Booking Calendar', () => {
		expect(sendOf('calendarConnection', 'setBookingCalendar', 'connectionId')).toBeUndefined();
		expect(sendOf('calendarConnection', 'setBookingCalendar', 'remoteCalendarId')?.value).toContain(
			'__||__',
		);
	});
});

describe('Pro event type fixes (live on FluentBooking Pro 2.6.0, 2026-12-08)', () => {
	it.each(['recurringEnabled', 'recurringFixedCount'])(
		"sends %s as the string FluentBooking's 'in:true,false' rule accepts",
		(name) => {
			expect(sendOf('eventType', 'setRecurrence', name)?.value).toBe(
				'={{ $value ? "true" : "false" }}',
			);
		},
	);
});
