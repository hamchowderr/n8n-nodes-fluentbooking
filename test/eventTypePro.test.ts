import { describe, expect, it } from 'vitest';
import { unwrapSmsUnlessSmartCodes } from '../nodes/Fluentbooking/resources/eventType/pro';
import { context } from './helpers';

describe('unwrapSmsUnlessSmartCodes', () => {
	const { ctx } = context({});

	it('returns the notifications object', async () => {
		const out = await unwrapSmsUnlessSmartCodes.call(ctx, [
			{ json: { notifications: { booking_conf_attendee: { enabled: false } } } },
		], { statusCode: 200, headers: {}, body: {} });
		expect(out).toEqual([{ json: { booking_conf_attendee: { enabled: false } } }]);
	});

	it('returns an empty object when FluentBooking answers notifications: ""', async () => {
		const out = await unwrapSmsUnlessSmartCodes.call(ctx, [{ json: { notifications: '' } }], {
			statusCode: 200,
			headers: {},
			body: {},
		});
		expect(out).toEqual([{ json: {} }]);
	});

	it('keeps the whole response when smart codes were asked for', async () => {
		const items = [{ json: { notifications: '', smart_codes: {} } }];
		const out = await unwrapSmsUnlessSmartCodes.call(ctx, items, {
			statusCode: 200,
			headers: {},
			body: {},
		});
		expect(out).toBe(items);
	});
});
