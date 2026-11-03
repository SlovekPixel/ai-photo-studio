import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineProject } from 'vitest/config';

// Без плагина generouted: он пишет src/router/router.ts относительно cwd,
// а тесты могут запускаться из корня монорепо.
export default defineProject({
  plugins: [react()],
  resolve: {
    alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    name: 'frontend',
    root: fileURLToPath(new URL('.', import.meta.url)),
    environment: 'jsdom',
    setupFiles: ['./src/vitest-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // generouted собирает роуты через import.meta.glob — пакет должен пройти через трансформацию Vite
    server: { deps: { inline: ['@generouted/react-router'] } },
  },
});
