import type { ListTypesResponse } from '@shared-calendar/shared';
import { z } from 'zod';
import { handler } from '../../handlers/listAvailabilityTypes';
import { CALENDAR_ID, calendarCall } from './calendarPath';
import { typeForModel } from './result';
import type { ReadTool, ToolDefinition } from './tool';

// The tool for GET /calendars/{calendarId}/types (docs/CONVERSATIONAL_ARCHITECTURE.md section 3):
// the kinds of appointment the Administrator offers. Both roles; the route answers them alike.

const Input = z.object({ calendarId: CALENDAR_ID }).strict();

export const listTypesDefinition: ToolDefinition = {
  name: 'list_types',
  description:
    'Lists the appointment types of the calendar (for example "Visit" or "Phone call"), each with its id, its name and its capacity: how many people it holds at the same time. ' +
    'Every bookable time belongs to one type. Use it when the person asks which kinds of appointment exist.',
  kind: 'read',
  roles: ['admin', 'user'],
  input: () => Input,
  reads: 'types',
};

const parts: ReadTool<z.infer<typeof Input>> = {
  definition: listTypesDefinition,
  toHandler: { handler, request: ({ calendarId }) => calendarCall(calendarId, 'GET', '/types') },
  toModel: (body) => ({
    fields: {},
    list: { name: 'types', items: (body as ListTypesResponse).types.map(typeForModel) },
  }),
};
export const listTypes = parts as ReadTool;
