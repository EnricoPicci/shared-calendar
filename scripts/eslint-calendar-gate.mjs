// ESLint rule `local/calendar-gate`: a handler of a route that names a calendar asks the gate
// before it touches the calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 12.1). In
// a file the rule is switched on for:
// - a function imported from one of the modules that know a calendar's tables
//   (`lib/calendarDb`, `lib/mailDb`), or from the module that reads a calendar's people
//   (`lib/calendarPeople`), may be called only after a call of the gate, `enterCalendar` or
//   `resolveAccess`, imported from `lib/access`: the first such call in the file must stand
//   after the gate's;
// - the calendar that stands in for all (`lib/interimCalendar`) is not imported at all.
// The option `open` names the functions of those modules that touch no calendar and need no gate
// (reading the deployment's configuration). The rule reads one file: it cannot follow a call into
// another module, so a handler calls the gate itself, not through a helper.

const GATED_MODULE = /(^|\/)lib\/(calendarDb|mailDb|calendarPeople)(\.[jt]s)?$/;
const GATE_MODULE = /(^|\/)lib\/access(\.[jt]s)?$/;
const INTERIM_MODULE = /(^|\/)lib\/interimCalendar(\.[jt]s)?$/;
const GATES = new Set(['resolveAccess', 'enterCalendar']);

const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'A handler of a route that names a calendar calls the gate before it touches the calendar' },
    schema: [{ type: 'object', properties: { open: { type: 'array', items: { type: 'string' } } }, additionalProperties: false }],
    messages: {
      noGate: "'{{name}}' touches a calendar: call the gate, enterCalendar of backend/src/lib/access.ts, before it, and answer what it refuses.",
      late: "'{{name}}' is called before the gate: enterCalendar comes first.",
      interim: 'A route that names a calendar takes the calendar from its path, through the gate: no import of the interim calendar.',
    },
  },
  create(context) {
    const open = new Set(context.options[0]?.open ?? []);
    // The local names of the functions that touch a calendar, and of the gate.
    const gated = new Set();
    const gates = new Set();
    // The calls found, in the order of the file.
    const gateCalls = [];
    const gatedCalls = [];

    return {
      ImportDeclaration(node) {
        const from = node.source.value;
        if (INTERIM_MODULE.test(from)) context.report({ node, messageId: 'interim' });
        if (node.importKind === 'type') return;
        for (const spec of node.specifiers) {
          if (spec.type !== 'ImportSpecifier' || spec.importKind === 'type') continue;
          const imported = spec.imported.name ?? spec.imported.value;
          if (GATED_MODULE.test(from) && !open.has(imported)) gated.add(spec.local.name);
          if (GATE_MODULE.test(from) && GATES.has(imported)) gates.add(spec.local.name);
        }
      },
      CallExpression(node) {
        if (node.callee.type !== 'Identifier') return;
        if (gates.has(node.callee.name)) gateCalls.push(node);
        else if (gated.has(node.callee.name)) gatedCalls.push(node);
      },
      'Program:exit'() {
        const gateAt = gateCalls.length > 0 ? Math.min(...gateCalls.map((call) => call.range[0])) : null;
        for (const call of gatedCalls) {
          if (gateAt === null) context.report({ node: call, messageId: 'noGate', data: { name: call.callee.name } });
          else if (call.range[0] < gateAt) context.report({ node: call, messageId: 'late', data: { name: call.callee.name } });
        }
      },
    };
  },
};

export default rule;
