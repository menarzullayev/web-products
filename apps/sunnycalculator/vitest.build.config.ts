import { defineConfig } from 'vitest/config';

/** Reads the finished build in dist and dist-full. */
export default defineConfig({ test: { include: ['tests/build/**/*.test.ts'] } });
