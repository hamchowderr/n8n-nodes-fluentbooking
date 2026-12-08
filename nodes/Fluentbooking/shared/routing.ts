import type {
	DeclarativeRestApiSettings,
	IDataObject,
	IExecutePaginationFunctions,
	IExecuteSingleFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	IDisplayOptions,
	INodeProperties,
	JsonObject,
	INodePropertyOptions,
	PostReceiveAction,
	PreSendAction,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { pathSegment } from './connection';
import { failureInSuccess, fluentApiError } from './errors';
import { pathResolvers } from './resolvers';
import { getPath } from './transport';

/**
 * Declarative routing helpers. Every operation's routing is built with
 * `operationRouting()`, so every request gets the same path handling,
 * error mapping and response unwrapping. Template: copy as-is to other
 * Fluent plugin packages; plugin-specific path lookups live in `resolvers.ts`.
 */

export const PAGE_SIZE = 100;

export interface OperationSpec {
	method: IHttpRequestMethods;
	/** Endpoint path with `{parameterName}` tokens, e.g. `/feeds/{postId}/comments`. */
	path: string;
	/** The route comes from the Pro add-on. */
	pro?: boolean;
	/** Where the record (or list of records) sits in the response, e.g. `feed` or `feeds.data`. */
	rootProperty?: string;
	/** Replace the response with `{ deleted: true }`. */
	deleted?: boolean;
	/** Fields kept when the 'Simplify' parameter is on. */
	simplifyFields?: string[];
	/** Fixed query parameters sent with every request of the operation. */
	qs?: IDataObject;
	/** Extra preSend steps, run after path parameters are resolved. */
	preSend?: PreSendAction[];
	/** Extra postReceive steps, run after unwrapping and simplifying. */
	postReceive?: PostReceiveAction[];
}

function itemIndexOf(context: IExecuteSingleFunctions): number {
	try {
		return context.getItemIndex();
	} catch {
		return 0;
	}
}

interface ResourceLocatorValue {
	__rl?: boolean;
	mode?: string;
	value?: unknown;
}

/**
 * Resolves one ID parameter to a path segment. Tokens with an entry in
 * `pathResolvers` (for example a member's user ID looked up from a username)
 * are resolved there; every other token is read from the parameter of the
 * same name, resource locators included.
 */
export async function resolveIdParameter(
	this: IExecuteSingleFunctions,
	name: string,
): Promise<string> {
	const resolver = pathResolvers[name];
	if (resolver) return toSegment(this, name, await resolver.call(this));
	const raw = this.getNodeParameter(name, undefined, { extractValue: false }) as
		| ResourceLocatorValue
		| string
		| number
		| undefined;
	const isLocator = typeof raw === 'object' && raw !== null;
	const value: unknown = isLocator
		? this.getNodeParameter(name, undefined, { extractValue: true })
		: raw;
	return toSegment(this, name, value);
}

function toSegment(context: IExecuteSingleFunctions, name: string, value: unknown): string {
	try {
		return pathSegment(value);
	} catch {
		throw new NodeOperationError(context.getNode(), `'${String(value ?? '')}' isn't a valid ID`, {
			description: `Choose a record from the list or enter its ID in the '${name}' parameter.`,
			itemIndex: itemIndexOf(context),
		});
	}
}

/** Replaces `{parameterName}` tokens in `template` with resolved path segments. */
export async function resolvePath(
	this: IExecuteSingleFunctions,
	template: string,
): Promise<{ url: string; qs: IDataObject }> {
	const tokens = Array.from(template.matchAll(/\{(\w+)\}/g)).map((match) => match[1]);
	let url = template;
	for (const name of tokens) {
		url = url.replace(`{${name}}`, await resolveIdParameter.call(this, name));
	}
	return { url, qs: {} };
}

/** preSend: resolves the `{parameterName}` tokens in the request URL. */
export const resolvePathParameters: PreSendAction = async function (
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const template = String(requestOptions.url ?? '');
	if (!/\{\w+\}/.test(template)) return requestOptions;
	const { url, qs } = await resolvePath.call(this, template);
	return { ...requestOptions, url, qs: { ...((requestOptions.qs as IDataObject) ?? {}), ...qs } };
};

/** postReceive factory: maps any non-2xx response, or a failure inside a 200, to a clear error. */
export function checkResponse(
	spec: Pick<OperationSpec, 'pro' | 'rootProperty'>,
): PostReceiveAction {
	const expectKey = spec.rootProperty ? spec.rootProperty.split('.')[0] : undefined;
	return async function (
		this: IExecuteSingleFunctions,
		items: INodeExecutionData[],
		response: IN8nHttpFullResponse,
	): Promise<INodeExecutionData[]> {
		const itemIndex = itemIndexOf(this);
		if (response.statusCode >= 300) {
			throw fluentApiError(this.getNode(), response.statusCode, response.body, {
				pro: spec.pro,
				itemIndex,
			});
		}
		const failure = failureInSuccess(response.body, expectKey);
		if (failure) {
			throw new NodeApiError(this.getNode(), (response.body ?? {}) as JsonObject, {
				message: `${failure} [item ${itemIndex}]`,
				description: 'Check the node parameters and run the node again.',
				itemIndex,
			});
		}
		return items;
	};
}

/** postReceive factory: returns the record, or one item per record, found at `path`. */
export function unwrap(path: string): PostReceiveAction {
	return async function (
		this: IExecuteSingleFunctions,
		items: INodeExecutionData[],
	): Promise<INodeExecutionData[]> {
		const value = getPath(items[0]?.json, path);
		if (Array.isArray(value)) return value.map((json) => ({ json: json as IDataObject }));
		if (value && typeof value === 'object') return [{ json: value as IDataObject }];
		return [];
	};
}

/**
 * postReceive factory for the 'Output' parameter. `fields` is the simplified
 * set; its first entry is the record's ID, which 'Selected Fields' always keeps.
 */
export function simplify(fields: string[]): PostReceiveAction {
	return async function (
		this: IExecuteSingleFunctions,
		items: INodeExecutionData[],
	): Promise<INodeExecutionData[]> {
		const output = this.getNodeParameter('output', 'simplified') as string;
		if (output === 'raw') return items;
		const keep =
			output === 'selected'
				? [fields[0], ...(this.getNodeParameter('fields', []) as string[])]
				: fields;
		return items.map((item) => {
			const json: IDataObject = {};
			for (const field of keep) {
				if (item.json[field] !== undefined) json[field] = item.json[field];
			}
			return { ...item, json };
		});
	};
}

/** postReceive: replaces the response with `{ deleted: true }` (n8n UX guidelines). */
export const markDeleted: PostReceiveAction = async function (): Promise<INodeExecutionData[]> {
	return [{ json: { deleted: true } }];
};

/**
 * Pagination for 'Return All': requests `page` 1, 2, … with `per_page` in the
 * query string until a page comes back short.
 */
export async function paginateAll(
	this: IExecutePaginationFunctions,
	requestData: DeclarativeRestApiSettings.ResultOptions,
): Promise<INodeExecutionData[]> {
	const results: INodeExecutionData[] = [];
	for (let page = 1; page <= 10_000; page++) {
		const pageItems = await this.makeRoutingRequest({
			...requestData,
			options: {
				...requestData.options,
				qs: { ...(requestData.options.qs ?? {}), page, per_page: PAGE_SIZE },
			},
		});
		results.push(...pageItems);
		if (pageItems.length < PAGE_SIZE) break;
	}
	return results;
}

/** Builds the `routing` for one operation option. */
export function operationRouting(spec: OperationSpec): INodePropertyOptions['routing'] {
	const postReceive: PostReceiveAction[] = [checkResponse(spec)];
	if (spec.deleted) {
		postReceive.push(markDeleted);
	} else if (spec.rootProperty) {
		postReceive.push(unwrap(spec.rootProperty));
	}
	if (spec.simplifyFields) postReceive.push(simplify(spec.simplifyFields));
	postReceive.push(...(spec.postReceive ?? []));

	return {
		request: { method: spec.method, url: spec.path, ...(spec.qs ? { qs: spec.qs } : {}) },
		send: { preSend: [resolvePathParameters, ...(spec.preSend ?? [])] },
		output: { postReceive },
	};
}

/**
 * 'Return All' + 'Limit' for a Get Many operation. Pass `paginated: false`
 * for endpoints that return the whole list in one response (post comments):
 * Limit then only trims the output.
 */
export function getManyFields(
	show: NonNullable<IDisplayOptions['show']>,
	{ paginated = true }: { paginated?: boolean } = {},
): INodeProperties[] {
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			displayOptions: { show },
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			...(paginated
				? {
						routing: {
							send: { paginate: '={{ $value }}' },
							operations: { pagination: paginateAll },
						},
					}
				: {}),
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			displayOptions: { show: { ...show, returnAll: [false] } },
			typeOptions: { minValue: 1 },
			default: 50,
			description: 'Max number of results to return',
			routing: {
				...(paginated ? { send: { type: 'query' as const, property: 'per_page' } } : {}),
				output: { maxResults: '={{ $value }}' },
			},
		},
	];
}

/** Turns an API key such as `comments_count` into a label such as "Comments Count". */
function fieldLabel(key: string): string {
	return key
		.replace(/([a-z])([A-Z])/g, '$1_$2')
		.split('_')
		.map((word) => (word === 'id' ? 'ID' : word.charAt(0).toUpperCase() + word.slice(1)))
		.join(' ');
}

/**
 * The 'Output' parameter (n8n UX guidelines for AI tool nodes): Simplified,
 * Raw, or Selected Fields, plus the field picker for Selected Fields.
 * `allFields` is every top-level field the API returns for the record.
 */
export function outputFields(
	show: NonNullable<IDisplayOptions['show']>,
	idField: string,
	allFields: string[],
): INodeProperties[] {
	return [
		{
			displayName: 'Output',
			name: 'output',
			type: 'options',
			description:
				"How much of each record to return. With an AI agent, 'Selected Fields' keeps its context small.",
			displayOptions: { show },
			default: 'simplified',
			options: [
				{
					name: 'Raw',
					value: 'raw',
					description: 'Return every field FluentBooking sends',
				},
				{
					name: 'Selected Fields',
					value: 'selected',
					description: 'Return only the fields you choose, plus the ID',
				},
				{
					name: 'Simplified',
					value: 'simplified',
					description: 'Return the 10 or fewer most useful fields',
				},
			],
		},
		{
			displayName: 'Fields',
			name: 'fields',
			type: 'multiOptions',
			displayOptions: { show: { ...show, output: ['selected'] } },
			default: [],
			description: `Fields to return. '${fieldLabel(idField)}' is always included.`,
			options: allFields
				.filter((field) => field !== idField)
				.map((field) => ({ name: fieldLabel(field), value: field }))
				.sort((a, b) => a.name.localeCompare(b.name)),
		},
	];
}

const isPlainObject = (value: unknown): value is IDataObject =>
	value !== null && typeof value === 'object' && !Array.isArray(value);

/** Merges `values` into `target`, nested objects key by key; `target` is not changed. */
export function deepMerge(target: IDataObject, values: IDataObject): IDataObject {
	const merged: IDataObject = { ...target };
	for (const [key, value] of Object.entries(values)) {
		const current = merged[key];
		merged[key] =
			isPlainObject(current) && isPlainObject(value) ? deepMerge(current, value) : value;
	}
	return merged;
}

/**
 * preSend factory: merges fixed values into the request body. Nested objects
 * are merged, so values that parameters already put under the same key (for
 * example `calendar.author_timezone` next to a fixed `calendar.type`) stay.
 */
export function addToBody(values: IDataObject): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		return {
			...requestOptions,
			body: deepMerge((requestOptions.body as IDataObject) ?? {}, values),
		};
	};
}

/**
 * preSend factory: puts a parameter's value (a resource locator's extracted
 * value, or a plain value) into the request body under `property`. Used where
 * the API takes an ID in the body rather than the path.
 */
export function parameterToBody(name: string, property: string): PreSendAction {
	return async function (
		this: IExecuteSingleFunctions,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const value = await resolveIdParameter.call(this, name);
		return {
			...requestOptions,
			body: {
				...((requestOptions.body as IDataObject) ?? {}),
				[property]: decodeURIComponent(value),
			},
		};
	};
}

/** Adds `'@version'` to a property's `displayOptions.show`. */
export function forVersion(property: INodeProperties, versions: number[]): INodeProperties {
	return {
		...property,
		displayOptions: {
			...property.displayOptions,
			show: { ...property.displayOptions?.show, '@version': versions },
		},
	};
}

/**
 * Optional fields grouped in a collection (n8n review, node version 2).
 * Version 1 keeps `fields` at the top level, so saved workflows keep their
 * values; from version 2 they are options of the collection, which keeps
 * each field's routing. `existing` is a collection the operation already
 * had: version 1 keeps it as it was, version 2 adds the fields to it.
 */
export function optionalFields(
	collection: { displayName: string; name: string; show: NonNullable<IDisplayOptions['show']> },
	fields: INodeProperties[],
	existing?: INodeProperties,
): INodeProperties[] {
	const options = [
		...((existing?.options as INodeProperties[] | undefined) ?? []),
		...fields.map(({ displayOptions, ...field }) => {
			// A field shown for fewer operations than the collection keeps that limit.
			const operations = displayOptions?.show?.operation;
			const narrower =
				operations && JSON.stringify(operations) !== JSON.stringify(collection.show.operation);
			return narrower
				? { ...field, displayOptions: { show: { '/operation': operations } } }
				: field;
		}),
	].sort((a, b) => a.displayName.localeCompare(b.displayName));
	const placeholder =
		collection.displayName === 'Filters'
			? 'Add Filter'
			: collection.displayName === 'Options'
				? 'Add Option'
				: 'Add Field';
	return [
		...fields.map((field) => forVersion(field, [1])),
		...(existing ? [forVersion(existing, [1])] : []),
		{
			displayName: collection.displayName,
			name: collection.name,
			type: 'collection',
			placeholder,
			default: {},
			displayOptions: { show: { ...collection.show, '@version': [2] } },
			options,
		},
	];
}

/**
 * Reads an optional field that version 1 has at the top level and version 2
 * keeps in the collection `collection`.
 */
export function versionedParameter(
	this: IExecuteSingleFunctions,
	name: string,
	collection: string,
	fallback: unknown,
): unknown {
	if (this.getNode().typeVersion < 2) return this.getNodeParameter(name, fallback);
	const values = this.getNodeParameter(collection, {}) as IDataObject;
	return values[name] ?? fallback;
}
