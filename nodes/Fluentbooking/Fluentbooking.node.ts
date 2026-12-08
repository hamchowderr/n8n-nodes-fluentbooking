import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { listSearch } from './listSearch';
import {
	availabilityScheduleFields,
	availabilityScheduleOperations,
} from './resources/availabilitySchedule';
import { bookingFields, bookingOperations } from './resources/booking';
import { bookingNoteFields, bookingNoteOperations } from './resources/bookingNote';
import { calendarFields, calendarOperations } from './resources/calendar';
import {
	calendarConnectionFields,
	calendarConnectionOperations,
} from './resources/calendarConnection';
import { couponFields, couponOperations } from './resources/coupon';
import { eventTypeFields, eventTypeOperations } from './resources/eventType';
import {
	eventTypeIntegrationFields,
	eventTypeIntegrationOperations,
} from './resources/eventTypeIntegration';
import { eventTypeWebhookFields, eventTypeWebhookOperations } from './resources/eventTypeWebhook';
import { hostFields, hostOperations } from './resources/host';
import { paymentMethodFields, paymentMethodOperations } from './resources/paymentMethod';
import { reportFields, reportOperations } from './resources/report';
import { settingFields, settingOperations } from './resources/setting';

export class Fluentbooking implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'FluentBooking',
		name: 'fluentbooking',
		icon: {
			light: 'file:../../icons/fluentbooking.svg',
			dark: 'file:../../icons/fluentbooking.dark.svg',
		},
		group: ['transform'],
		version: [1, 2],
		defaultVersion: 2,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Manage calendars, event types, bookings, availability schedules, integrations and settings in FluentBooking',
		defaults: {
			name: 'FluentBooking',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'fluentbookingApi', required: true }],
		requestDefaults: {
			// The credential turns these relative paths into the site's REST URL.
			ignoreHttpStatusErrors: true,
			returnFullResponse: true,
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json',
			},
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Availability Schedule', value: 'availabilitySchedule' },
					{ name: 'Booking', value: 'booking' },
					{ name: 'Booking Note', value: 'bookingNote' },
					{ name: 'Calendar', value: 'calendar' },
					{ name: 'Calendar Connection', value: 'calendarConnection' },
					{ name: 'Coupon', value: 'coupon' },
					{ name: 'Event Type', value: 'eventType' },
					{ name: 'Event Type Integration', value: 'eventTypeIntegration' },
					{ name: 'Event Type Webhook', value: 'eventTypeWebhook' },
					{ name: 'Host', value: 'host' },
					{ name: 'Payment Method', value: 'paymentMethod' },
					{ name: 'Report', value: 'report' },
					{ name: 'Setting', value: 'setting' },
				],
				default: 'booking',
			},
			availabilityScheduleOperations,
			...availabilityScheduleFields,
			bookingOperations,
			...bookingFields,
			bookingNoteOperations,
			...bookingNoteFields,
			calendarOperations,
			...calendarFields,
			calendarConnectionOperations,
			...calendarConnectionFields,
			couponOperations,
			...couponFields,
			eventTypeOperations,
			...eventTypeFields,
			eventTypeIntegrationOperations,
			...eventTypeIntegrationFields,
			eventTypeWebhookOperations,
			...eventTypeWebhookFields,
			hostOperations,
			...hostFields,
			paymentMethodOperations,
			...paymentMethodFields,
			reportOperations,
			...reportFields,
			settingOperations,
			...settingFields,
		],
	};

	methods = { listSearch };
}
