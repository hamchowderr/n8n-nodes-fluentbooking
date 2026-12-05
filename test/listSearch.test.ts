import type { ILoadOptionsFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { listSearch } from '../nodes/Fluentbooking/listSearch';
import { loader } from './helpers';

const withCalendar = (ctx: ILoadOptionsFunctions, value: unknown) =>
	Object.assign(ctx, {
		getCurrentNodeParameter: () => value,
	}) as ILoadOptionsFunctions;

describe('listSearch', () => {
	it('searchCalendars sends the search and pages by last_page', async () => {
		const { ctx, request } = loader([
			{ calendars: { data: [{ id: 1, title: 'labadmin' }], last_page: 2 } },
		]);
		const out = await listSearch.searchCalendars.call(ctx, 'lab');
		expect(out).toEqual({ results: [{ name: 'labadmin (#1)', value: '1' }], paginationToken: '2' });
		expect(request.mock.calls[0][1]).toMatchObject({
			url: '/calendars',
			qs: { page: 1, per_page: 50, 'query[search]': 'lab' },
		});
	});

	it('searchCalendarEvents lists the chosen calendar’s event types', async () => {
		const { ctx, request } = loader([
			{
				calendar: {
					slots: [
						{ id: 1, title: '30 Minute Meeting', duration: 30, status: 'active' },
						{ id: 4, title: 'Draft Event', duration: 60, status: 'draft' },
					],
				},
			},
		]);
		const out = await listSearch.searchCalendarEvents.call(withCalendar(ctx, '1'), 'draft');
		expect(out.results).toEqual([{ name: 'Draft Event (60 min, draft)', value: '4' }]);
		expect(request.mock.calls[0][1].url).toBe('/calendars/1');
	});

	it('searchCalendarEvents is empty until a calendar is chosen', async () => {
		const { ctx, request } = loader([]);
		expect(await listSearch.searchCalendarEvents.call(withCalendar(ctx, ''))).toEqual({
			results: [],
		});
		expect(request).not.toHaveBeenCalled();
	});

	it('searchEvents labels each event type with its calendar', async () => {
		const { ctx } = loader([
			{
				calendars: {
					data: [{ id: 2, title: 'Lab Member', slots: [{ id: 5, title: 'Consultation', duration: 45 }] }],
					last_page: 1,
				},
			},
		]);
		const out = await listSearch.searchEvents.call(ctx);
		expect(out).toEqual({
			results: [{ name: 'Lab Member: Consultation (45 min)', value: '5' }],
			paginationToken: undefined,
		});
	});

	it('searchBookings reads the newest bookings with the API search', async () => {
		const { ctx, request } = loader([
			{
				schedules: {
					data: [
						{
							id: 1,
							first_name: 'Ada',
							last_name: 'Lovelace',
							start_time: '2026-12-07 15:00:00',
							calendar_event: { title: '30 Minute Meeting' },
						},
					],
					last_page: 1,
				},
			},
		]);
		const out = await listSearch.searchBookings.call(ctx, 'ada');
		expect(out.results).toEqual([
			{ name: 'Ada Lovelace, 30 Minute Meeting, 2026-12-07 15:00:00 UTC (#1)', value: '1' },
		]);
		expect(request.mock.calls[0][1].qs).toMatchObject({
			'filters[period]': 'latest_bookings',
			search: 'ada',
		});
	});

	it('searchSchedules filters locally and pages by total', async () => {
		const { ctx } = loader([
			{
				availabilities: {
					data: [
						{ id: 3, title: 'Weekend Hours', host_name: 'labadmin' },
						{ id: 1, title: 'Weekly Hours', host_name: 'labadmin' },
					],
					total: 120,
				},
			},
		]);
		const out = await listSearch.searchSchedules.call(ctx, 'weekend');
		expect(out).toEqual({
			results: [{ name: 'Weekend Hours (labadmin, #3)', value: '3' }],
			paginationToken: '2',
		});
	});
});
