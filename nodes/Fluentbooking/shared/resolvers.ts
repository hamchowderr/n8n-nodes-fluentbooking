import type { IExecuteSingleFunctions } from 'n8n-workflow';

/**
 * FluentBooking-specific path tokens that can't be read straight from a
 * parameter, keyed by token name. Each resolver returns the raw value; the
 * routing helpers encode it as a path segment.
 */
export type PathResolver = (this: IExecuteSingleFunctions) => Promise<string>;

/** None today: every path parameter maps straight to a node parameter. */
export const pathResolvers: Record<string, PathResolver> = {};
