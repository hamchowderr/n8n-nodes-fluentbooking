import type { IDataObject, IHttpRequestOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { webhookToBody } from '../nodes/Fluentbooking/resources/eventTypeWebhook';
import { context } from './helpers';

const base = {
	webhookName: 'New bookings',
	webhookUrl: 'https://example.com/hook',
	webhookTriggers: ['after_booking_scheduled'],
};

async function body(parameters: IDataObject) {
	const { ctx } = context(parameters);
	const options = await webhookToBody.call(ctx, { url: '/x' } as IHttpRequestOptions);
	return options.body as IDataObject;
}

// Shape verified live on FluentBooking Pro 2.6.0 (dev.otakusolutions.io, 2026-12-08).
describe('webhookToBody', () => {
	it('sends id 0 and the form defaults on create', async () => {
		expect(await body({ ...base, operation: 'create' })).toEqual({
			webhook: {
				id: 0,
				settings: {
					name: 'New bookings',
					request_url: 'https://example.com/hook',
					event_triggers: ['after_booking_scheduled'],
					enabled: true,
					request_method: 'POST',
					request_format: 'JSON',
					request_body: 'all_data',
					fields: [{ key: '', value: '' }],
					with_header: 'nop',
					request_headers: [{ key: '', value: '' }],
				},
			},
		});
	});

	it('sends the webhook ID, fields and headers on update', async () => {
		const result = await body({
			...base,
			operation: 'update',
			webhookId: '7',
			webhookBody: 'selected_fields',
			webhookFields: { pairs: [{ key: 'email', value: '{{guest.email}}' }] },
			webhookHeaders: { pairs: [{ key: 'X-Secret', value: 's' }] },
		});
		const webhook = result.webhook as IDataObject;
		expect(webhook.id).toBe(7);
		expect(webhook.settings).toMatchObject({
			request_body: 'selected_fields',
			fields: [{ key: 'email', value: '{{guest.email}}' }],
			with_header: 'yup',
			request_headers: [{ key: 'X-Secret', value: 's' }],
		});
	});
});
