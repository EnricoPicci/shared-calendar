import { z } from 'zod';
import { handler } from '../../handlers/listCalendarUsers';
import { CALENDAR_ID, calendarCall } from './calendarPath';
import { acceptedUsers, personName } from './result';
import type { ReadTool, ToolDefinition } from './tool';

// The tool for GET /calendars/{calendarId}/users (docs/MULTI_CALENDAR_ARCHITECTURE.md section
// 11.1): the Users an appointment can be booked for. The Administrator only; the route refuses
// anybody else. Claude gets each User's identifier and first and last name, and nothing else of a
// person.

const Input = z.object({ calendarId: CALENDAR_ID }).strict();

export const listUsersDefinition: ToolDefinition = {
  name: 'list_users',
  description:
    'Lists the Users of the calendar, each with a "userId" and a first and last name: the people an appointment can be booked for. Administrators are not in the list. ' +
    'Use it when the person asks who the Users are, and to find the "userId" of the User a name means before booking an appointment for that User. When a name fits several Users, ask the person which one they mean.',
  kind: 'read',
  roles: ['admin'],
  input: () => Input,
  reads: 'users',
};

const parts: ReadTool<z.infer<typeof Input>> = {
  definition: listUsersDefinition,
  toHandler: { handler, request: ({ calendarId }) => calendarCall(calendarId, 'GET', '/users') },
  // The e-mail address, the postal address and the dates of the invitation are not something an
  // answer needs: none of them is given to Claude.
  toModel: (body) => ({ fields: {}, list: { name: 'users', items: acceptedUsers(body).map((user) => ({ userId: user.userId, name: personName(user) })) } }),
};
export const listUsers = parts as ReadTool;
