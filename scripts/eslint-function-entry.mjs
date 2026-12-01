// ESLint rule `local/function-entry`: the entry file of a Lambda function that serves several
// routes (backend/src/functions/<name>.ts) imports the module that picks a handler by the route,
// `../lib/routes`, the handlers of its own routes, and nothing else. Whatever an entry imports is
// bundled into its function, so this is what keeps a handler out of a function whose role it was
// never meant to run with: no handler that writes in the function of the reads, none that changes
// the calendar or sends a mail in the assistant's.
// The option `handlers` names the handler files of the function, without folder or extension, as
// FUNCTION_ROUTES of eslint.config.js lists them. Every way to bring a module in is refused but
// a plain `import … from` of an allowed one: `export … from`, `import()`, `require()` and
// `import x = require()` too, and an import of types only, which an entry does not need.

const ROUTES_MODULE = '../lib/routes';
const HANDLER = /^\.\.\/handlers\/([A-Za-z0-9]+)$/;

const rule = {
  meta: {
    type: 'problem',
    docs: { description: 'An entry file of a function imports only ../lib/routes and the handlers of its own routes' },
    schema: [{ type: 'object', properties: { handlers: { type: 'array', items: { type: 'string' } } }, additionalProperties: false }],
    messages: {
      notOwn: "'{{name}}' is not a handler of this function's routes: its routes and their handlers are in FUNCTION_ROUTES of eslint.config.js.",
      other: "An entry file imports '../lib/routes' and the handlers of its own routes, nothing else: not '{{from}}'.",
      indirect: 'An entry file brings a module in with a plain import only: no import(), no require() and no export from.',
    },
  },
  create(context) {
    const own = new Set(context.options[0]?.handlers ?? []);

    function check(node, from) {
      if (from === ROUTES_MODULE) return;
      const name = typeof from === 'string' ? HANDLER.exec(from)?.[1] : undefined;
      if (name === undefined) context.report({ node, messageId: 'other', data: { from: String(from) } });
      else if (!own.has(name)) context.report({ node, messageId: 'notOwn', data: { name } });
    }

    return {
      ImportDeclaration(node) {
        check(node, node.source.value);
      },
      ExportNamedDeclaration(node) {
        if (node.source) context.report({ node, messageId: 'indirect' });
      },
      ExportAllDeclaration(node) {
        context.report({ node, messageId: 'indirect' });
      },
      ImportExpression(node) {
        context.report({ node, messageId: 'indirect' });
      },
      TSImportEqualsDeclaration(node) {
        context.report({ node, messageId: 'indirect' });
      },
      CallExpression(node) {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require') context.report({ node, messageId: 'indirect' });
      },
    };
  },
};

export default rule;
