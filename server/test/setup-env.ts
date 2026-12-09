import { TEST_ENV } from './test-env';

Object.assign(process.env, TEST_ENV);

// Load the real PDF engine through Node's ESM interop, which Jest 29 does not implement.
jest.mock('pdfmake', () => process.getBuiltinModule('node:module')!.createRequire(__filename)('pdfmake'));
