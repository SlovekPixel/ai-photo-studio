import { fileURLToPath } from 'node:url';
import swc from 'unplugin-swc';
import { defineProject } from 'vitest/config';

// Отдельно от vite.config.ts: vite-plugin-node в тестах не нужен,
// а SWC нужен для emitDecoratorMetadata (DI Nest в e2e-тестах).
export default defineProject({
  oxc: false,
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    name: 'backend',
    root: fileURLToPath(new URL('.', import.meta.url)),
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // каждое e2e-приложение получает свою чистую БД; журнал пишется, консоль молчит;
    // S3 не настроен: тесты не доберутся до настоящего бакета, даже если ключи есть в окружении
    env: {
      DATABASE_PATH: ':memory:',
      LOG_LEVEL: 'silent',
      STORAGE_S3_BUCKET: '',
      STORAGE_S3_ACCESS_KEY_ID: '',
      STORAGE_S3_SECRET_ACCESS_KEY: '',
      // ключи сервисов из окружения разработчика не переносятся в «Настройки» тестовых приложений
      COMFYUI_API_KEY: '',
      YANDEX_DISK_TOKEN: '',
    },
  },
});
