/** Combined coverage: unit + e2e projects. Run with `npm run test:cov`. */
const path = require('path');
const unit = require('./jest.config');
const e2e = require('./test/jest-e2e.config');

const strip = ({ collectCoverageFrom: _c, coverageDirectory: _d, ...rest }) => rest;

module.exports = {
  projects: [strip(unit), { ...strip(e2e), rootDir: path.resolve(__dirname) }],
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/**/*.spec.ts'],
  coverageDirectory: 'coverage',
  coverageReporters: ['text-summary', 'text', 'lcov'],
};
