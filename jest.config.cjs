const os = require('os');

// Half the machine's threads, and no more workers than memory holds at about 2 GiB each (a worker, its
// ts-jest, and the PoB engines it starts: one engine is about 400 MB at PoB 0.25). At 16 workers a 15 GiB
// WSL ran out of memory at the 0.25 pin and the kernel killed engines (SIGKILL) mid-suite (2026-12-11).
const WORKER_MEMORY = 2 * 1024 ** 3;
const maxWorkers = Math.max(1, Math.min(Math.floor(os.cpus().length / 2), Math.floor(os.totalmem() / WORKER_MEMORY)));

/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  watchman: false,
  roots: ['<rootDir>/tests'],
  // C-18: scrub cookies, temp builds/state dirs and a one-time engine probe before any worker
  // starts; live fetch disabled in every test file.
  globalSetup: '<rootDir>/tests/setup/global.ts',
  setupFiles: ['<rootDir>/tests/setup/env.ts'],
  testTimeout: 60000,
  // Half the machine's threads: each worker can start a PoB engine, and a full run at the default (threads - 1)
  // saturated a 32-thread box and starved the terminal (2026-10-18). Capped by memory too (above).
  maxWorkers,
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: 'tsconfig.test.json',
      },
    ],
  },
  testMatch: [
    '**/tests/**/*.test.ts',
  ],
  // C-19, review S17: the timing NFR tests, compile time (AC-P37, fixed 100 s threshold) and trade-query
  // generation (AC-T22, 8 s per slot), run alone, in the `mise run test` task's own --runInBand step after
  // the parallel run, never inside it.
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/tests/integration/compilePlanNfr.test.ts',
    '<rootDir>/tests/integration/tradeQueryNfr.test.ts',
  ],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/**/*.test.ts',
  ],
  coverageDirectory: 'coverage',
  verbose: true,
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
};
