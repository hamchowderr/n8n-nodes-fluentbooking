import { describe, expect, it } from 'vitest';
import {
	failureInSuccess,
	fluentApiError,
	validationMessages,
} from '../nodes/Fluentbooking/shared/errors';
import { node } from './helpers';

describe('fluentApiError', () => {
	it('maps 401 to a credential message', () => {
		const error = fluentApiError(node, 401, { message: 'Sorry' }, { itemIndex: 2 });
		expect(error.message).toContain('[item 2]');
		expect(error.description).toBeTruthy();
	});

	it('maps a missing Pro route to the Pro message', () => {
		const error = fluentApiError(node, 404, { code: 'rest_no_route' }, { pro: true });
		expect(error.message).toContain('FluentBooking Pro');
	});

	it('does not blame Pro for a missing free route', () => {
		const error = fluentApiError(node, 404, { code: 'rest_no_route' });
		expect(error.message).not.toContain('Pro');
	});

	it('lists validation messages for 422', () => {
		const error = fluentApiError(node, 422, {
			message: 'Validation failed',
			errors: { email: { required: 'Email is required' } },
		});
		expect(`${error.message} ${error.description}`).toContain('Email is required');
	});

	it('treats 5xx as temporary', () => {
		const error = fluentApiError(node, 503, {});
		expect(error.httpCode).toBe('503');
	});
});

describe('validationMessages', () => {
	it('flattens field → rule → message', () => {
		expect(validationMessages({ errors: { title: { required: 'Title is required' } } })).toEqual([
			'title: Title is required',
		]);
	});
});

describe('failureInSuccess', () => {
	it('catches status false', () => {
		expect(failureInSuccess({ status: false, message: 'Nope' })).toBe('Nope');
	});
	it('catches a missing expected key', () => {
		expect(failureInSuccess({ message: 'Post not found' }, 'feed')).toBe('Post not found');
	});
	it('passes a normal body', () => {
		expect(failureInSuccess({ feed: { id: 1 } }, 'feed')).toBeUndefined();
	});
});

describe('FluentBooking permission refusals', () => {
	it("keeps FluentBooking's own message next to the field details", () => {
		const error = fluentApiError(node, 422, {
			message: 'Please install FluentHub from GitHub',
			toolkit_download_url: 'https://example.com/toolkit',
		});
		expect(error.message).toBe('Please install FluentHub from GitHub');
		expect(error.description).toContain('https://example.com/toolkit');
	});

	it('maps a 422 with permission_failed to the permission message', () => {
		const error = fluentApiError(node, 422, {
			message: 'You do not have permission to view members',
			permission_failed: true,
		});
		expect(error.message).toContain("doesn't have permission");
		expect(error.description).toContain('You do not have permission to view members');
	});

	it('maps a 422 "not found" to a missing record', () => {
		const error = fluentApiError(node, 422, { message: 'Space not found' });
		expect(error.message).toBe('Space not found');
	});
});
