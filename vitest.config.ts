import { defineConfig } from 'vitest/config';

// Один запуск на весь монорепо (и для IDE): у каждого app свой vitest.config.ts
export default defineConfig({
  test: {
    projects: ['apps/*/vitest.config.ts'],
  },
});
