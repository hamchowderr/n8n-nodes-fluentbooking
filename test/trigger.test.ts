import type { IDataObject, INode, IPollFunctions } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	FluentbookingTrigger,
	advance,
	isNew,
} from '../nodes/FluentbookingTrigger/FluentbookingTrigger.node';

const node: INode = {
	id: 'node-1',
	name: 'FluentBooking Trigger',
	type: 'n8n-nodes-fluentbooking.fluentbookingTrigger',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

const booking = (id: number, createdAt: string, updatedAt = createdAt) => ({
	id,
	created_at: createdAt,
	updated_at: updatedAt,
});

function poller(
	mode: 'manual' | 'trigger',
	staticData: IDataObject,
	pages: IDataObject[][],
	parameters: IDataObject = {
		event: 'newBooking',
		calendarId: { __rl: true, mode: 'list', value: '' },
	},
	typeVersion = 1,
) {
	const request = vi.fn();
	for (const data of pages) {
		request.mockResolvedValueOnce({ statusCode: 200, body: { schedules: { data } } });
	}
	const getNodeParameter = (name: string, fallback?: unknown, options?: IDataObject) => {
		const value = name in parameters ? parameters[name] : fallback;
		if (options?.extractValue && value && typeof value === 'object') {
			return (value as IDataObject).value;
		}
		return value;
	};
	const partial: Partial<IPollFunctions> = {
		getNode: () => ({ ...node, typeVersion }),
		getMode: () => mode,
		getNodeParameter: getNodeParameter as IPollFunctions['getNodeParameter'],
		getWorkflowStaticData: () => staticData,
		helpers: {
			httpRequestWithAuthentication: request,
			returnJsonArray: (data: IDataObject[]) => data.map((json) => ({ json })),
		} as unknown as IPollFunctions['helpers'],
	};
	return { ctx: partial as IPollFunctions, request };
}

const trigger = new FluentbookingTrigger();

describe('cursor', () => {
	const cursor = { time: '2026-12-05 10:00:00', ids: ['5'] };

	it('treats later bookings, and unseen bookings at the same second, as new', () => {
		expect(isNew(booking(6, '2026-12-05 10:00:01'), cursor, 'created_at')).toBe(true);
		expect(isNew(booking(7, '2026-12-05 10:00:00'), cursor, 'created_at')).toBe(true);
		expect(isNew(booking(5, '2026-12-05 10:00:00'), cursor, 'created_at')).toBe(false);
		expect(isNew(booking(9, '2026-12-05 09:59:59'), cursor, 'created_at')).toBe(false);
	});

	it('moves to the newest second and keeps every ID seen there', () => {
		expect(
			advance(
				cursor,
				[booking(7, '2026-12-05 10:00:00'), booking(8, '2026-12-05 10:00:03')],
				'created_at',
			),
		).toEqual({ time: '2026-12-05 10:00:03', ids: ['8'] });
		expect(advance(cursor, [booking(7, '2026-12-05 10:00:00')], 'created_at')).toEqual({
			time: '2026-12-05 10:00:00',
			ids: ['5', '7'],
		});
	});
});

describe('FluentBooking Trigger', () => {
	it('polls and is not usable as a tool', () => {
		expect(trigger.description.usableAsTool).toBeUndefined();
		expect(trigger.description.polling).toBe(true);
		expect(trigger.description.version).toEqual([1, 2]);
	});

	it('registers its webhook only in webhook mode', () => {
		const [hook] = trigger.description.webhooks ?? [];
		expect(hook.httpMethod).toBe('={{$parameter["mode"] === "webhook" ? "POST" : ""}}');
		expect(trigger.webhookMethods.default.create).toBeTypeOf('function');
	});

	it('does not poll in webhook mode', async () => {
		const { ctx, request } = poller('trigger', {}, [], { mode: 'webhook' }, 2);
		expect(await trigger.poll.call(ctx)).toBeNull();
		expect(request).not.toHaveBeenCalled();
	});

	it('version 2 reads the calendar from Options', async () => {
		const state: IDataObject = {};
		const { ctx, request } = poller(
			'trigger',
			state,
			[[]],
			{
				mode: 'polling',
				event: 'newBooking',
				options: { calendarId: { __rl: true, mode: 'id', value: '3' } },
			},
			2,
		);
		await trigger.poll.call(ctx);
		expect(request.mock.calls[0][1].qs).toMatchObject({ 'filters[author]': '3' });
		expect(state).toHaveProperty(['newBooking:3']);
	});

	it('version 2 without a calendar watches every calendar', async () => {
		const state: IDataObject = {};
		const { ctx, request } = poller('trigger', state, [[]], { event: 'newBooking' }, 2);
		await trigger.poll.call(ctx);
		expect(request.mock.calls[0][1].qs).not.toHaveProperty('filters[author]');
		expect(state).toHaveProperty(['newBooking:']);
	});

	it('only sets the cursor on the first poll, reading the newest bookings', async () => {
		const state: IDataObject = {};
		const { ctx, request } = poller('trigger', state, [
			[booking(8, '2026-12-05 10:00:00'), booking(7, '2026-12-05 10:00:00')],
		]);
		expect(await trigger.poll.call(ctx)).toBeNull();
		expect(state['newBooking:']).toEqual({ time: '2026-12-05 10:00:00', ids: ['8', '7'] });
		expect(request.mock.calls[0][1]).toMatchObject({
			url: '/schedules',
			qs: { 'filters[period]': 'latest_bookings', page: 1, per_page: 50 },
		});
	});

	it('remembers an empty site, so the first booking counts as new', async () => {
		const state: IDataObject = {};
		await trigger.poll.call(poller('trigger', state, [[]]).ctx);
		expect(state['newBooking:']).toEqual({ time: '', ids: [] });
		const { ctx } = poller('trigger', state, [[booking(1, '2026-12-05 10:00:00')]]);
		const out = await trigger.poll.call(ctx);
		expect(out?.[0].map((item) => item.json.id)).toEqual([1]);
	});

	it('returns the newest booking in a manual test without moving the cursor', async () => {
		const cursor = { time: '2026-12-01 00:00:00', ids: ['1'] };
		const state: IDataObject = { 'newBooking:': cursor };
		const { ctx, request } = poller('manual', state, [[booking(50, '2026-12-05 10:00:00')]]);
		const out = await trigger.poll.call(ctx);
		expect(out?.[0]).toHaveLength(1);
		expect(state['newBooking:']).toEqual(cursor);
		expect(request.mock.calls[0][1].qs).toMatchObject({ per_page: 1 });
	});

	it('emits only new bookings, oldest first, and moves the cursor', async () => {
		const state: IDataObject = { 'newBooking:': { time: '2026-12-05 10:00:00', ids: ['48'] } };
		const { ctx } = poller('trigger', state, [
			[
				booking(51, '2026-12-05 10:05:00'),
				booking(49, '2026-12-05 10:00:00'),
				booking(48, '2026-12-05 10:00:00'),
				booking(40, '2026-12-05 09:00:00'),
			],
		]);
		const out = await trigger.poll.call(ctx);
		expect(out?.[0].map((item) => item.json.id)).toEqual([49, 51]);
		expect(state['newBooking:']).toEqual({ time: '2026-12-05 10:05:00', ids: ['51'] });
	});

	it('returns nothing when nothing is new', async () => {
		const state: IDataObject = { 'newBooking:': { time: '2026-12-05 10:00:00', ids: ['48'] } };
		const { ctx } = poller('trigger', state, [[booking(48, '2026-12-05 10:00:00')]]);
		expect(await trigger.poll.call(ctx)).toBeNull();
	});

	it('pages on while a whole page is new', async () => {
		const state: IDataObject = { 'newBooking:': { time: '2026-12-01 00:00:00', ids: [] } };
		const full = Array.from({ length: 50 }, (_, i) => booking(200 - i, '2026-12-05 10:00:00'));
		const { ctx, request } = poller('trigger', state, [full, [booking(1, '2026-11-01 00:00:00')]]);
		const out = await trigger.poll.call(ctx);
		expect(out?.[0]).toHaveLength(50);
		expect(request).toHaveBeenCalledTimes(2);
		expect(request.mock.calls[1][1].qs).toMatchObject({ page: 2 });
	});

	it('Booking Cancelled reads the cancelled list by its update time', async () => {
		const state: IDataObject = { 'bookingCancelled:': { time: '2026-12-05 10:00:00', ids: [] } };
		const { ctx, request } = poller(
			'trigger',
			state,
			[[booking(4, '2026-11-01 08:00:00', '2026-12-05 11:00:00')]],
			{ event: 'bookingCancelled', calendarId: { __rl: true, mode: 'list', value: '' } },
		);
		const out = await trigger.poll.call(ctx);
		expect(out?.[0].map((item) => item.json.id)).toEqual([4]);
		expect(request.mock.calls[0][1].qs).toMatchObject({ 'filters[period]': 'cancelled' });
		expect(state['bookingCancelled:']).toEqual({ time: '2026-12-05 11:00:00', ids: ['4'] });
	});

	it('watches one calendar when one is chosen, with its own cursor', async () => {
		const state: IDataObject = {};
		const { ctx, request } = poller('trigger', state, [[]], {
			event: 'newBooking',
			calendarId: { __rl: true, mode: 'id', value: '2' },
		});
		await trigger.poll.call(ctx);
		expect(request.mock.calls[0][1].qs).toMatchObject({ 'filters[author]': '2' });
		expect(state).toHaveProperty(['newBooking:2']);
	});
});
