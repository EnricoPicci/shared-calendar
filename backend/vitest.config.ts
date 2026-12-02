import { defineConfig } from 'vitest/config';

// Integration tests need the local Docker stack (docs/ARCHITECTURE.md section 8),
// so they only run when RUN_INTEGRATION=1 is set.
const runIntegration = process.env.RUN_INTEGRATION === '1';

export default defineConfig({
  test: {
    // Without RUN_INTEGRATION the integration project selects no files; that is not a failure.
    passWithNoTests: !runIntegration,
    // The shared libraries must stay at 100 % line coverage (docs/IMPLEMENTATION_PLAN.md step 4),
    // and so must the assistant's core (docs/CONVERSATIONAL_ARCHITECTURE.md section 12.2), the
    // entry files of the functions that serve several routes, and the handlers, which hold each
    // route's rules.
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts', 'src/assistant/**/*.ts', 'src/functions/**/*.ts', 'src/handlers/**/*.ts'],
      reporter: ['text', 'html'],
      thresholds: { lines: 100 },
    },
    projects: [
      {
        test: {
          name: 'unit',
          globals: true,
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          globals: true,
          environment: 'node',
          include: runIntegration ? ['tests/integration/**/*.test.ts'] : [],
          // Checks that the local stack is up before any journey runs.
          globalSetup: runIntegration ? ['tests/integration/setup.ts'] : [],
          // One file at a time: every file shares one sam local, one DynamoDB Local and one cognito-local.
          fileParallelism: false,
          // sam local starts a Lambda container on the first call of each function.
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
