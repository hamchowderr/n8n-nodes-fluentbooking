import type {
	IDataObject,
	IExecuteSingleFunctions,
	ILoadOptionsFunctions,
	INode,
} from 'n8n-workflow';
import { vi } from 'vitest';

export const node: INode = {
	id: 'node-1',
	name: 'FluentBooking',
	type: 'n8n-nodes-fluentbooking.fluentbooking',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

/** A resource locator value. */
export const rl = (mode: string, value: string) => ({ __rl: true, mode, value });

/**
 * A mocked IExecuteSingleFunctions: parameters by name (resource locators
 * unwrap with extractValue), and httpRequestWithAuthentication answering with
 * the given responses in order.
 */
export function context(
	parameters: IDataObject,
	responses: Array<{ statusCode: number; body: unknown }> = [],
): { ctx: IExecuteSingleFunctions; request: ReturnType<typeof vi.fn> } {
	const request = vi.fn();
	for (const response of responses) request.mockResolvedValueOnce(response);
	const getNodeParameter = (name: string, fallback?: unknown, options?: IDataObject) => {
		const value = name in parameters ? parameters[name] : fallback;
		if (
			options?.extractValue &&
			value !== null &&
			typeof value === 'object' &&
			'__rl' in (value as IDataObject)
		) {
			return (value as IDataObject).value;
		}
		return value;
	};
	const partial: Partial<IExecuteSingleFunctions> = {
		getNode: () => node,
		getItemIndex: () => 0,
		getNodeParameter: getNodeParameter as IExecuteSingleFunctions['getNodeParameter'],
		helpers: {
			httpRequestWithAuthentication: request,
		} as unknown as IExecuteSingleFunctions['helpers'],
	};
	return { ctx: partial as IExecuteSingleFunctions, request };
}

/** A mocked ILoadOptionsFunctions (or IPollFunctions) answering 200 with each body in order. */
export function loader(bodies: unknown[], mode = 'trigger') {
	const request = vi.fn();
	for (const body of bodies) request.mockResolvedValueOnce({ statusCode: 200, body });
	const partial: Partial<ILoadOptionsFunctions> = {
		getNode: () => node,
		helpers: {
			httpRequestWithAuthentication: request,
		} as unknown as ILoadOptionsFunctions['helpers'],
	};
	return { ctx: Object.assign(partial, { getMode: () => mode }) as ILoadOptionsFunctions, request };
}
