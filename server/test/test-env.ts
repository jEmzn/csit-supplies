/** Environment used by the e2e suite (separate DB from dev.db). */
export const TEST_ENV = {
  DATABASE_URL: 'file:./test.db',
  JWT_SECRET: 'e2e-test-secret',
  CORS_ORIGIN: 'http://localhost:5173',
  PUBLIC_BASE_URL: '',
  PORT: '3000',
};
