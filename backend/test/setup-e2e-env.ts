// E2E tests must never connect to the regular local database or send real
// notifications. CI can override only the dedicated E2E database URL.
// dotenv never overrides variables already set, and every assignment below
// runs after it, so it only contributes values this file leaves untouched
// (SEED_DEMO_MANAGER_PASSWORD, the one the seeded demo manager was created with).
import 'dotenv/config';

if (!process.env.SEED_DEMO_MANAGER_PASSWORD) {
  throw new Error(
    'SEED_DEMO_MANAGER_PASSWORD must be set (backend/.env or the shell) to run the e2e suite.',
  );
}

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  'postgresql://poblex:poblex_local_dev@localhost:5433/poblex_e2e?schema=public';
process.env.JWT_ACCESS_SECRET = 'poblex-e2e-only-access-secret';
process.env.CORS_ORIGIN = 'http://localhost:5000';
process.env.FCM_PROJECT_ID = '';
process.env.FCM_CREDENTIALS_JSON = '';
