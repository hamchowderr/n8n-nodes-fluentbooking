import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { Fluentbooking } from '../nodes/Fluentbooking/Fluentbooking.node';
import codex from '../nodes/Fluentbooking/Fluentbooking.node.json';
import routesJson from '../docs/research/fluentbooking-routes.json';

interface Route {
	m: string;
	p: string;
	pro: boolean;
}

const routes = routesJson as Route[];

/** `/feeds/{feed_id}/comments/{comment_id}` → `/feeds/{}/comments/{}` */
const normalise = (path: string) => path.replace(/\{\w+\}/g, '{}');
const known = new Map(routes.map((route) => [`${route.m} ${normalise(route.p)}`, route]));

const description = new Fluentbooking().description;
const operations = description.properties.filter(
	(property): property is INodeProperties => property.name === 'operation',
);

const rows = operations.flatMap((property) =>
	(property.options as INodePropertyOptions[]).map((option) => ({
		resource: String(property.displayOptions?.show?.resource?.[0]),
		operation: String(option.value),
		option,
	})),
);

const routeOf = (option: INodePropertyOptions) => {
	const request = option.routing?.request;
	return known.get(`${String(request?.method)} ${normalise(String(request?.url))}`);
};

describe('every operation calls a documented FluentBooking route', () => {
	it.each(rows.map((row) => [`${row.resource}.${row.operation}`, row]))('%s', (_name, row) => {
		expect(row.option.routing?.request?.method).toBeTruthy();
		expect(routeOf(row.option)).toBeDefined();
	});
});

describe('operation copy follows the n8n UX guidelines', () => {
	it.each(rows.map((row) => [`${row.resource}.${row.operation}`, row]))('%s', (_name, row) => {
		const { option } = row;
		expect(option.action).toMatch(/^[A-Z][a-z]/);
		expect(option.action).not.toMatch(/\b(a|an|the)\b/);
		expect(option.description).toMatch(/^[A-Z]/);
		if (row.operation === 'getAll') expect(option.action).toMatch(/^Get many /);
	});

	it('marks every Pro operation in its description', () => {
		for (const row of rows) {
			if (routeOf(row.option)?.pro) {
				expect(row.option.description).toMatch(/^Requires FluentBooking Pro\./);
			}
		}
	});

	it('sorts resources and operations alphabetically', () => {
		const resource = description.properties.find((property) => property.name === 'resource');
		const names = (resource?.options as INodePropertyOptions[]).map((option) => option.name);
		expect(names).toEqual([...names].sort());
		for (const property of operations) {
			const ops = (property.options as INodePropertyOptions[]).map((option) => option.name);
			expect(ops).toEqual([...ops].sort());
		}
	});
});

describe('node description', () => {
	it('is usable as a tool and has a subtitle', () => {
		expect(description.usableAsTool).toBe(true);
		expect(description.subtitle).toBeTruthy();
	});

	it('never sends a base URL of its own (the credential builds it)', () => {
		expect(description.requestDefaults?.baseURL).toBeUndefined();
	});

	it('has a codex file that names this node', () => {
		expect(codex.node).toBe(`n8n-nodes-fluentbooking.${description.name}`);
		expect(codex.categories.every((category) => !['trigger', 'output'].includes(category))).toBe(
			true,
		);
	});

	it('starts booleans with "Whether" and placeholders with "e.g."', () => {
		const walk = (properties: INodeProperties[]): INodeProperties[] =>
			properties.flatMap((property) => [
				property,
				...walk(
					((property.options ?? []) as INodeProperties[]).filter(
						(option) => typeof option === 'object' && 'type' in option,
					),
				),
			]);
		for (const property of walk(description.properties)) {
			if (property.type === 'boolean') expect(property.description).toMatch(/^Whether /);
			if (property.placeholder && !['collection', 'fixedCollection'].includes(property.type)) {
				expect(property.placeholder).toMatch(/^e\.g\. /);
			}
		}
	});
});
