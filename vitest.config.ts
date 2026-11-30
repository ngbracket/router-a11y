import { defineConfig } from 'vitest/config';

// Tests run the real Angular Router in a zoneless TestBed. Components are
// JIT-compiled and written without decorators, so no Angular build step.
export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['tests/**/*.spec.ts'],
  },
});
