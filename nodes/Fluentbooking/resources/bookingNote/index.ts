import type { INodeProperties } from 'n8n-workflow';
import { bookingLocator } from '../../shared/descriptions';
import { getManyFields, operationRouting, optionalFields } from '../../shared/routing';

/**
 * Private notes a host keeps on a booking (FluentBooking Pro). A note can be
 * copied once to the attendee's FluentCRM profile when it is added.
 */

const resource = 'bookingNote';
const show = (operation: string[]) => ({ resource: [resource], operation });
const body = (property: string) => ({ send: { type: 'body' as const, property } });

const notes = '/schedules/{bookingId}/notes';
const note = `${notes}/{noteId}`;

export const bookingNoteOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options: [
		{
			name: 'Create',
			value: 'create',
			action: 'Create booking note',
			description:
				"Requires FluentBooking Pro. Add a private note to a booking, and optionally copy it to the attendee's FluentCRM profile.",
			routing: operationRouting({ method: 'POST', path: notes, pro: true }),
		},
		{
			name: 'Delete',
			value: 'delete',
			action: 'Delete booking note',
			description: 'Requires FluentBooking Pro. Permanently remove a note from a booking.',
			routing: operationRouting({ method: 'DELETE', path: note, pro: true, deleted: true }),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many booking notes',
			description: "Requires FluentBooking Pro. List a booking's notes, newest first.",
			routing: operationRouting({ method: 'GET', path: notes, pro: true, rootProperty: 'notes' }),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update booking note',
			description:
				"Requires FluentBooking Pro. Replace a note's text and title. A copy already on a FluentCRM profile doesn't change.",
			routing: operationRouting({ method: 'PUT', path: note, pro: true }),
		},
	],
	default: 'getAll',
};

export const bookingNoteFields: INodeProperties[] = [
	{ ...bookingLocator, displayOptions: { show: show(['create', 'delete', 'getAll', 'update']) } },
	{
		displayName: 'Note ID',
		name: 'noteId',
		description: "The note's ID, which 'Get Many' returns",
		type: 'number',
		default: 0,
		required: true,
		displayOptions: { show: show(['delete', 'update']) },
	},
	{
		displayName: 'Note',
		name: 'note',
		description: 'The note text, up to 20,000 characters. Plain text only.',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		required: true,
		displayOptions: { show: show(['create', 'update']) },
		routing: body('note'),
	},
	...optionalFields(
		{
			displayName: 'Additional Fields',
			name: 'additionalFields',
			show: show(['create', 'update']),
		},
		[
			{
				displayName: 'Title',
				name: 'title',
				description:
					'A heading for the note, up to 192 characters. Empty uses "Note added by" and the author\'s name.',
				type: 'string',
				default: '',
				displayOptions: { show: show(['create', 'update']) },
				routing: body('title'),
			},
			{
				displayName: 'Add to FluentCRM Profile',
				name: 'addToCrm',
				description:
					"Whether to also copy the note to the attendee's FluentCRM contact. Needs FluentCRM; group bookings can't be copied.",
				type: 'boolean',
				default: false,
				displayOptions: { show: show(['create']) },
				routing: {
					send: { type: 'body', property: 'add_to_crm', value: '={{ $value ? "yes" : "no" }}' },
				},
			},
		],
	),
	...getManyFields(show(['getAll']), { paginated: false }),
];
