import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
	INodePropertyOptions,
	PreSendAction,
} from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { Fluentbooking } from '../nodes/Fluentbooking/Fluentbooking.node';
import { context, node } from './helpers';

/**
 * n8n's Creator Portal review of 0.3.0: optional fields go in collections
 * (node version 2), while version 1 keeps them at the top level so saved
 * workflows keep their values.
 */
const description = new Fluentbooking().description;
const properties = description.properties;

const shownFor = (
	property: INodeProperties,
	resource: string,
	operation: string,
	version: number,
) => {
	const show = property.displayOptions?.show;
	return (
		!!show?.resource?.includes(resource) &&
		!!show?.operation?.includes(operation) &&
		(!show['@version'] || (show['@version'] as number[]).includes(version))
	);
};

const topLevel = (resource: string, operation: string, version: number) =>
	properties.filter((property) => shownFor(property, resource, operation, version));

// [resource, operation, field, collection]
const MOVED: Array<[string, string, string, string]> = [
	['availabilitySchedule', 'create', 'scheduleTimezone', 'additionalFields'],
	['availabilitySchedule', 'getAll', 'hostId', 'filters'],
	['booking', 'getAll', 'period', 'filters'],
	['booking', 'export', 'period', 'filters'],
	['booking', 'getRescheduleTimes', 'timesTimezone', 'options'],
	['booking', 'getRescheduleTimes', 'startDate', 'options'],
	['booking', 'getGroupAttendees', 'attendeeSearch', 'attendeeFilters'],
	['booking', 'searchCrmContacts', 'crmSearch', 'crmFilters'],
	['bookingNote', 'create', 'title', 'additionalFields'],
	['bookingNote', 'update', 'title', 'additionalFields'],
	['bookingNote', 'create', 'addToCrm', 'additionalFields'],
	['calendar', 'getAll', 'search', 'filters'],
	['calendar', 'create', 'locationTitle', 'additionalFields'],
	['coupon', 'getForEventType', 'search', 'filters'],
	['eventType', 'create', 'eventDescription', 'additionalFields'],
	['eventType', 'update', 'eventDescription', 'additionalFields'],
	['eventType', 'getAvailableTimes', 'timesTimezone', 'options'],
	['eventType', 'getBookingPage', 'startDate', 'options'],
	['eventType', 'setHosts', 'organizerId', 'options'],
	['eventType', 'setOneOffTimes', 'reserveTime', 'options'],
	['eventType', 'getOneOffTimes', 'oneOffStartDate', 'options'],
	['paymentMethod', 'getWooProducts', 'search', 'options'],
	['paymentMethod', 'getWooProducts', 'includeId', 'options'],
	['report', 'getGraph', 'graphFrom', 'graphOptions'],
	['report', 'getGraph', 'graphTo', 'graphOptions'],
	['host', 'searchUsers', 'search', 'filters'],
];

describe('optional fields (review item 2)', () => {
	it('the action node has versions 1 and 2, 2 by default', () => {
		expect(description.version).toEqual([1, 2]);
		expect(description.defaultVersion).toBe(2);
	});

	it.each(MOVED)('%s > %s: %s moves into %s', (resource, operation, name, collectionName) => {
		const v1 = topLevel(resource, operation, 1).find((property) => property.name === name);
		expect(v1, 'version 1 keeps it at the top level').toBeDefined();
		expect(v1?.displayOptions?.show?.['@version']).toEqual([1]);
		expect(topLevel(resource, operation, 2).some((property) => property.name === name)).toBe(false);

		const collection = topLevel(resource, operation, 2).find(
			(property) => property.name === collectionName && property.type === 'collection',
		);
		expect(collection?.displayOptions?.show?.['@version']).toEqual([2]);
		const option = (collection?.options as INodeProperties[]).find((o) => o.name === name);
		expect(option).toBeDefined();
		expect(option?.required).toBeUndefined();
		expect(option?.routing).toEqual(v1?.routing);
	});

	it('Add to FluentCRM Profile shows only on Create', () => {
		const collection = topLevel('bookingNote', 'update', 2).find(
			(property) => property.name === 'additionalFields',
		);
		const option = (collection?.options as INodeProperties[]).find((o) => o.name === 'addToCrm');
		expect(option?.displayOptions).toEqual({ show: { '/operation': ['create'] } });
	});

	it('version 2 keeps the existing booking filters', () => {
		const filters = topLevel('booking', 'getAll', 2).find(
			(property) => property.name === 'filters',
		);
		expect((filters?.options as INodeProperties[]).map((o) => o.name)).toEqual(
			expect.arrayContaining(['calendarId', 'email', 'period', 'search']),
		);
	});
});

describe('Location Title (review item 3)', () => {
	const titles = (operation: string) =>
		topLevel('eventType', operation, 2).filter((property) => property.name === 'locationTitle');

	it.each([
		['create', 'custom'],
		['update', 'in_person_organizer'],
	])('is required on %s for a %s location', (operation, locationType) => {
		const [title] = titles(operation);
		expect(title.required).toBe(true);
		expect(title.displayOptions?.show?.locationType).toEqual([locationType]);
	});

	it('version 1 keeps the optional field', () => {
		const v1 = topLevel('eventType', 'create', 1).filter(
			(property) => property.name === 'locationTitle',
		);
		expect(
			v1.some((property) => !property.required && property.displayOptions?.show?.['@version']),
		).toBe(true);
	});
});

describe('Get My Bookings (review item 1)', () => {
	const operation = properties
		.filter((property) => property.name === 'operation')
		.flatMap((property) => property.options as INodePropertyOptions[])
		.find((option) => option.value === 'getMine');
	const preSend = operation?.routing?.send?.preSend?.at(-1) as PreSendAction;
	const request: IHttpRequestOptions = { method: 'GET', url: '/bookings', qs: {} };

	function run(parameters: IDataObject, typeVersion: number, responses: unknown[] = []) {
		const { ctx, request: http } = context(
			parameters,
			responses.map((body) => ({ statusCode: 200, body })),
		);
		const versioned = {
			...ctx,
			getNode: () => ({ ...node, typeVersion }),
		} as IExecuteSingleFunctions;
		return { call: preSend.call(versioned, { ...request }), http };
	}

	it('has Return All and Limit in version 2', () => {
		const names = topLevel('booking', 'getMine', 2).map((property) => property.name);
		expect(names).toEqual(expect.arrayContaining(['returnAll', 'limit', 'myBookingFilters']));
		expect(names).not.toContain('myPeriod');
	});

	it('leaves version 1 requests as they were', async () => {
		const { call, http } = run({}, 1);
		expect(await call).toEqual(request);
		expect(http).not.toHaveBeenCalled();
	});

	it('sends the limit, every calendar and no period by default', async () => {
		const { call } = run({ returnAll: false, limit: 5, myBookingFilters: {} }, 2);
		expect((await call).qs).toEqual({ calendar_ids: ['all'], per_page: 5 });
	});

	it('sends the chosen calendars and period', async () => {
		const { call } = run(
			{ returnAll: false, limit: 5, myBookingFilters: { calendarIds: '1, 2', period: 'past' } },
			2,
		);
		expect((await call).qs).toEqual({ calendar_ids: ['1', '2'], period: 'past', per_page: 5 });
	});

	it('Return All reads the total, then asks for that many', async () => {
		const { call, http } = run({ returnAll: true, myBookingFilters: {} }, 2, [
			{ bookings: [{ id: 1 }], total: 37 },
		]);
		expect((await call).qs).toEqual({ calendar_ids: ['all'], per_page: 37 });
		expect(http.mock.calls[0][1]).toMatchObject({
			url: '/bookings',
			qs: { calendar_ids: ['all'], per_page: 1 },
		});
	});
});
