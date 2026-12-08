import type { IDataObject, IHookFunctions, IWebhookFunctions } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	DELIVERY_HEADER,
	FluentbookingProTrigger,
	feedUrl,
} from '../nodes/FluentbookingProTrigger/FluentbookingProTrigger.node';
import { node } from './helpers';

const URL = 'https://n8n.example.com/webhook/abc/webhook';
const PATH = '/calendars/1/events/2/webhooks';
const hooks = new FluentbookingProTrigger().webhookMethods.default;

function hookContext(
	staticData: IDataObject,
	responses: Array<{ statusCode: number; body: unknown }>,
	events: string[] = ['after_booking_scheduled'],
) {
	const parameters: IDataObject = { calendarId: 1, eventId: 2, events };
	const request = vi.fn();
	for (const response of responses) request.mockResolvedValueOnce(response);
	const partial: Partial<IHookFunctions> = {
		getNode: () => node,
		getNodeWebhookUrl: () => URL,
		getWorkflowStaticData: () => staticData,
		getWorkflow: (() => ({ id: 'wf1' })) as unknown as IHookFunctions['getWorkflow'],
		getNodeParameter: ((name: string) => parameters[name]) as IHookFunctions['getNodeParameter'],
		helpers: {
			httpRequestWithAuthentication: request,
		} as unknown as IHookFunctions['helpers'],
	};
	return { ctx: partial as IHookFunctions, request };
}

const feed = (id: number, url: string) => ({ id, settings: { request_url: url } });
const listed = (...feeds: IDataObject[]) => ({ statusCode: 200, body: { feeds } });
const ok = (body: IDataObject = { message: 'ok' }) => ({ statusCode: 200, body });

describe('feedUrl', () => {
	it('adds the trigger as the event query parameter', () => {
		expect(feedUrl(URL, 'after_booking_scheduled')).toBe(`${URL}?event=after_booking_scheduled`);
		expect(feedUrl(`${URL}?a=1`, 'x')).toBe(`${URL}?a=1&event=x`);
	});
});

describe('webhook lifecycle', () => {
	it('checkExists is false when no feed calls our URL', async () => {
		const { ctx, request } = hookContext({}, [listed(feed(3, 'https://elsewhere.test'))]);
		expect(await hooks.checkExists.call(ctx)).toBe(false);
		expect(request.mock.calls[0][1]).toMatchObject({ method: 'GET', url: PATH });
	});

	it('checkExists is true for our own feeds', async () => {
		const { ctx } = hookContext({ feedIds: [3], secret: 's' }, [
			listed(feed(3, feedUrl(URL, 'after_booking_scheduled'))),
		]);
		expect(await hooks.checkExists.call(ctx)).toBe(true);
	});

	it('replaces feeds whose secret is unknown', async () => {
		const { ctx, request } = hookContext({}, [
			listed(feed(3, feedUrl(URL, 'after_booking_scheduled'))),
			ok(),
		]);
		expect(await hooks.checkExists.call(ctx)).toBe(false);
		expect(request.mock.calls[1][1]).toMatchObject({ method: 'DELETE', url: `${PATH}/3` });
	});

	it('replaces feeds when the triggers changed', async () => {
		const { ctx, request } = hookContext(
			{ feedIds: [3], secret: 's' },
			[listed(feed(3, feedUrl(URL, 'after_booking_scheduled'))), ok()],
			['after_booking_scheduled', 'booking_schedule_cancelled'],
		);
		expect(await hooks.checkExists.call(ctx)).toBe(false);
		expect(request).toHaveBeenCalledTimes(2);
	});

	it('create adds one feed per trigger with the secret header', async () => {
		const staticData: IDataObject = {};
		const { ctx, request } = hookContext(
			staticData,
			[ok({ message: 'created', id: 5 }), ok({ message: 'created', id: 6 })],
			['after_booking_scheduled', 'booking_schedule_cancelled'],
		);
		expect(await hooks.create.call(ctx)).toBe(true);
		const first = request.mock.calls[0][1];
		expect(first).toMatchObject({ method: 'POST', url: PATH });
		expect(first.body.webhook).toMatchObject({
			id: 0,
			settings: {
				request_url: `${URL}?event=after_booking_scheduled`,
				event_triggers: ['after_booking_scheduled'],
				enabled: true,
				request_method: 'POST',
				request_format: 'JSON',
				request_body: 'all_data',
				with_header: 'yup',
			},
		});
		const secret = first.body.webhook.settings.request_headers[0];
		expect(secret.key).toBe(DELIVERY_HEADER);
		expect(staticData).toEqual({ feedIds: [5, 6], secret: secret.value });
		expect(request.mock.calls[1][1].body.webhook.settings.request_url).toBe(
			`${URL}?event=booking_schedule_cancelled`,
		);
	});

	it('create removes the feeds it made when a later one fails', async () => {
		const { ctx, request } = hookContext(
			{},
			[ok({ message: 'created', id: 5 }), { statusCode: 403, body: { message: 'no' } }, ok()],
			['after_booking_scheduled', 'booking_schedule_cancelled'],
		);
		await expect(hooks.create.call(ctx)).rejects.toThrow();
		expect(request.mock.calls[2][1]).toMatchObject({ method: 'DELETE', url: `${PATH}/5` });
	});

	it('create refuses an empty trigger list', async () => {
		const { ctx } = hookContext({}, [], []);
		await expect(hooks.create.call(ctx)).rejects.toThrow('Trigger On');
	});

	it('delete removes every stored feed and does not swallow failures', async () => {
		const staticData: IDataObject = { feedIds: [5, 6], secret: 's' };
		const { ctx, request } = hookContext(staticData, [ok(), ok()]);
		expect(await hooks.delete.call(ctx)).toBe(true);
		expect(request.mock.calls.map((call) => call[1].url)).toEqual([`${PATH}/5`, `${PATH}/6`]);
		expect(staticData).toEqual({});

		const failing = hookContext({ feedIds: [5] }, [{ statusCode: 500, body: {} }]);
		await expect(hooks.delete.call(failing.ctx)).rejects.toThrow();
	});
});

function webhookContext(secret: string | undefined, header: string | undefined) {
	const status = vi.fn();
	const json = vi.fn();
	status.mockReturnValue({ json });
	const body = { booking: { id: 42 }, calendar_event: { id: 2 } };
	const partial: Partial<IWebhookFunctions> = {
		getWorkflowStaticData: () => ({ secret }),
		getHeaderData: () => (header === undefined ? {} : { [DELIVERY_HEADER.toLowerCase()]: header }),
		getQueryData: () => ({ event: 'after_booking_scheduled' }),
		getBodyData: () => body,
		getResponseObject: (() => ({ status })) as unknown as IWebhookFunctions['getResponseObject'],
		helpers: {
			returnJsonArray: (data: IDataObject) => [{ json: data }],
		} as unknown as IWebhookFunctions['helpers'],
	};
	return { ctx: partial as IWebhookFunctions, status };
}

describe('webhook delivery', () => {
	const trigger = new FluentbookingProTrigger();

	it('emits the trigger with the booking when the secret matches', async () => {
		const { ctx } = webhookContext('abc', 'abc');
		const out = await trigger.webhook.call(ctx);
		expect(out.workflowData?.[0][0].json).toEqual({
			event: 'after_booking_scheduled',
			booking: { id: 42 },
			calendar_event: { id: 2 },
		});
	});

	it.each([
		['wrong', 'abc', 'abd'],
		['missing', 'abc', undefined],
		['unregistered', undefined, 'abc'],
	])('answers 401 when the secret is %s', async (_case, secret, header) => {
		const { ctx, status } = webhookContext(secret, header);
		const out = await trigger.webhook.call(ctx);
		expect(status).toHaveBeenCalledWith(401);
		expect(out).toEqual({ noWebhookResponse: true });
	});
});
