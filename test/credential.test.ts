import { describe, expect, it } from 'vitest';
import { FluentbookingApi } from '../credentials/FluentbookingApi.credentials';

const credential = new FluentbookingApi();
const credentials = {
	url: 'example.com/wp-admin/',
	username: 'admin',
	password: 'test-key-000',
	urlStyle: 'pretty',
	methodOverride: false,
};

describe('FluentbookingApi', () => {
	it('tests against a route every FluentBooking user can read', () => {
		expect(credential.test.request).toMatchObject({
			method: 'GET',
			url: '/calendars',
			qs: { per_page: 1 },
		});
	});

	it('marks only the application password as secret', () => {
		const secret = credential.properties
			.filter((property) => property.typeOptions?.password)
			.map((property) => property.name);
		expect(secret).toEqual(['password']);
	});

	it('adds basic auth and builds the site URL', async () => {
		const options = await credential.authenticate(credentials, {
			url: '/calendars',
			method: 'GET',
		});
		expect(options.url).toBe('https://example.com/wp-json/fluent-booking/v2/calendars');
		expect(options.auth).toEqual({ username: 'admin', password: 'test-key-000' });
	});

	it('uses rest_route on plain-permalink sites', async () => {
		const options = await credential.authenticate(
			{ ...credentials, urlStyle: 'plain' },
			{ url: '/calendars', method: 'GET', qs: { per_page: 1 } },
		);
		expect(options.url).toBe('https://example.com/');
		expect(options.qs).toEqual({ rest_route: '/fluent-booking/v2/calendars', per_page: 1 });
	});
});
