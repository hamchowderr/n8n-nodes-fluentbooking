import type { IDataObject, IHttpRequestOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	clockTime,
	eventLimitsToBody,
	eventTimeToBody,
	flattenSlots,
	jsonToBody,
	locationSetting,
	locationToBody,
	wallClockTime,
	weeklyHoursToBody,
	weeklySchedules,
} from '../nodes/Fluentbooking/shared/fluentbooking';
import { context } from './helpers';

const request = (body?: IDataObject): IHttpRequestOptions => ({ url: '/x', method: 'POST', body });

describe('clockTime', () => {
	it('pads hours and refuses anything that is not a time', () => {
		expect(clockTime('9:00')).toBe('09:00');
		expect(clockTime(' 17:30 ')).toBe('17:30');
		expect(clockTime('24:00')).toBeUndefined();
		expect(clockTime('9am')).toBeUndefined();
		expect(clockTime(undefined)).toBeUndefined();
	});
});

describe('weeklySchedules', () => {
	it('enables the chosen days with one slot and disables the rest', () => {
		const week = weeklySchedules(['mon', 'sat'], '09:00', '17:00');
		expect(Object.keys(week)).toEqual(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']);
		expect(week.mon).toEqual({ enabled: true, slots: [{ start: '09:00', end: '17:00' }] });
		expect(week.tue).toEqual({ enabled: false, slots: [] });
	});
});

describe('weeklyHoursToBody', () => {
	it('puts the week at a nested path, keeping what the body has', async () => {
		const { ctx } = context({ days: ['fri'], startTime: '8:00', endTime: '12:00' });
		const out = await weeklyHoursToBody('schedule.settings.weekly_schedules').call(
			ctx,
			request({ schedule: { settings: { timezone: 'UTC' } } }),
		);
		const settings = (out.body as IDataObject).schedule as IDataObject;
		expect(settings).toMatchObject({
			settings: {
				timezone: 'UTC',
				weekly_schedules: { fri: { enabled: true, slots: [{ start: '08:00', end: '12:00' }] } },
			},
		});
	});

	it('refuses a bad time and an end before the start', async () => {
		const bad = context({ days: ['fri'], startTime: 'noon', endTime: '12:00' });
		await expect(weeklyHoursToBody('w').call(bad.ctx, request())).rejects.toThrow(/need a time/);
		const late = context({ days: ['fri'], startTime: '13:00', endTime: '12:00' });
		await expect(weeklyHoursToBody('w').call(late.ctx, request())).rejects.toThrow(/later than/);
	});
});

describe('locationSetting', () => {
	it('keeps only the field each location type uses', () => {
		expect(
			locationSetting({ type: 'online_meeting', title: 'Zoom', meetingLink: 'https://x' }),
		).toEqual({
			type: 'online_meeting',
			title: 'Zoom',
			meeting_link: 'https://x',
		});
		expect(locationSetting({ type: 'custom', details: 'Room 4' })).toEqual({
			type: 'custom',
			title: '',
			description: 'Room 4',
		});
		expect(locationSetting({ type: 'phone_organizer', hostPhoneNumber: '+1555' })).toEqual({
			type: 'phone_organizer',
			title: '',
			host_phone_number: '+1555',
		});
		expect(locationSetting({ type: 'phone_guest' })).toEqual({ type: 'phone_guest', title: '' });
	});

	it('locationToBody sends a one-entry list', async () => {
		const { ctx } = context({ locationType: 'in_person_organizer', locationDetails: 'HQ' });
		const out = await locationToBody('settings.location_settings').call(ctx, request());
		expect(out.body).toEqual({
			settings: {
				location_settings: [{ type: 'in_person_organizer', title: '', description: 'HQ' }],
			},
		});
	});
});

describe('wallClockTime', () => {
	it('takes a time without an offset as already in the time zone', () => {
		expect(wallClockTime('2026-12-07 10:00', 'America/New_York')).toBe('2026-12-07 10:00:00');
		expect(wallClockTime('2026-12-07T10:00:30', 'UTC')).toBe('2026-12-07 10:00:30');
	});

	it('shows an instant in the time zone', () => {
		expect(wallClockTime('2026-12-07T15:00:00Z', 'America/New_York')).toBe('2026-12-07 10:00:00');
		expect(wallClockTime('2026-12-07T10:00:00+01:00', 'UTC')).toBe('2026-12-07 09:00:00');
	});

	it('refuses text that is not a date', () => {
		expect(wallClockTime('tomorrow', 'UTC')).toBeUndefined();
	});
});

describe('eventTimeToBody', () => {
	it('sends event_time and timezone', async () => {
		const { ctx } = context({
			eventTime: '2026-12-07T15:00:00.000Z',
			timezone: 'America/New_York',
		});
		const out = await eventTimeToBody.call(ctx, request({ name: 'Ada' }));
		expect(out.body).toEqual({
			name: 'Ada',
			event_time: '2026-12-07 10:00:00',
			timezone: 'America/New_York',
		});
	});

	it('names a bad time zone and a bad date', async () => {
		const zone = context({ eventTime: '2026-12-07T15:00:00Z', timezone: 'Mars/Base' });
		await expect(eventTimeToBody.call(zone.ctx, request())).rejects.toThrow(/isn't a time zone/);
		const date = context({ eventTime: 'soon', timezone: 'UTC' });
		await expect(eventTimeToBody.call(date.ctx, request())).rejects.toThrow(/isn't a date/);
	});
});

describe('flattenSlots', () => {
	it('returns one row per bookable time', () => {
		expect(
			flattenSlots(
				{
					'2026-12-07': [
						{ start: '2026-12-07 09:00:00', end: '2026-12-07 09:30:00', remaining: 1 },
					],
					'2026-12-08': [],
				},
				'UTC',
			),
		).toEqual([
			{
				date: '2026-12-07',
				start: '2026-12-07 09:00:00',
				end: '2026-12-07 09:30:00',
				timezone: 'UTC',
				remaining: 1,
			},
		]);
		expect(flattenSlots(null, 'UTC')).toEqual([]);
	});
});

describe('asSchedule', () => {
	it('renames a stored schedule row to the shape Get returns', async () => {
		const { asSchedule } = await import('../nodes/Fluentbooking/resources/availabilitySchedule');
		const { ctx } = context({});
		const row = {
			id: 4,
			object_id: 1,
			key: 'Hours',
			value: { timezone: 'UTC' },
			created_at: 'x',
			updated_at: 'y',
		};
		const out = await asSchedule.call(ctx, [{ json: row }], {
			statusCode: 200,
			headers: {},
			body: {},
		});
		expect(out[0].json).toEqual({
			id: 4,
			title: 'Hours',
			host_user_id: 1,
			settings: { timezone: 'UTC' },
			created_at: 'x',
			updated_at: 'y',
		});
		const read = { id: 3, title: 'Weekend Hours' };
		expect(
			(await asSchedule.call(ctx, [{ json: read }], { statusCode: 200, headers: {}, body: {} }))[0]
				.json,
		).toBe(read);
	});
});

describe('eventLimitsToBody', () => {
	it("sends every limit setting, with FluentBooking's defaults for empty ones", async () => {
		const { ctx } = context({});
		const out = await eventLimitsToBody.call(ctx, request());
		expect((out.body as IDataObject).settings).toEqual({
			schedule_conditions: { value: 4, unit: 'hours' },
			buffer_time_before: '0',
			buffer_time_after: '0',
			slot_interval: '',
			booking_frequency: { enabled: false, limits: [] },
			booking_duration: { enabled: false, limits: [] },
			lock_timezone: { enabled: false, timezone: '' },
		});
	});

	it('turns a limit group on when it has rows, and locks the time zone', async () => {
		const { ctx } = context({
			minimumNotice: 2,
			minimumNoticeUnit: 'days',
			bufferBefore: 10,
			slotInterval: 15,
			frequencyLimits: { limit: [{ unit: 'per_week', value: 3 }] },
			lockTimezone: ' Europe/London ',
		});
		const settings = ((await eventLimitsToBody.call(ctx, request())).body as IDataObject)
			.settings as IDataObject;
		expect(settings).toMatchObject({
			schedule_conditions: { value: 2, unit: 'days' },
			buffer_time_before: '10',
			slot_interval: '15',
			booking_frequency: { enabled: true, limits: [{ unit: 'per_week', value: 3 }] },
			lock_timezone: { enabled: true, timezone: 'Europe/London' },
		});
	});
});

describe('jsonToBody', () => {
	it('parses a JSON string, or takes an object as it is', async () => {
		const fromString = context({ fields: '[{"name":"name"}]' });
		const out = await jsonToBody('fields', 'Booking Fields', 'booking_fields').call(
			fromString.ctx,
			request({ keep: 1 }),
		);
		expect(out.body).toEqual({ keep: 1, booking_fields: [{ name: 'name' }] });
		const fromObject = context({ fields: { a: { enabled: true } } });
		const out2 = await jsonToBody('fields', 'Notifications', 'notifications').call(
			fromObject.ctx,
			request(),
		);
		expect(out2.body).toEqual({ notifications: { a: { enabled: true } } });
	});

	it('spreads an object into the body root when the path is empty', async () => {
		const fields = context({ fields: '{"slug":"intro","custom_redirect":{"enabled":false}}' });
		const out = await jsonToBody('fields', 'Settings', '').call(fields.ctx, request({ keep: 1 }));
		expect(out.body).toEqual({ keep: 1, slug: 'intro', custom_redirect: { enabled: false } });
	});

	it('refuses text that is not a JSON object or list', async () => {
		const bad = context({ fields: '{nope' });
		await expect(jsonToBody('fields', 'Booking Fields', 'x').call(bad.ctx, request())).rejects.toThrow(
			/'Booking Fields' isn't valid JSON/,
		);
		const scalar = context({ fields: '5' });
		await expect(jsonToBody('fields', 'Booking Fields', 'x').call(scalar.ctx, request())).rejects.toThrow(
			/needs a JSON object or list/,
		);
	});
});
