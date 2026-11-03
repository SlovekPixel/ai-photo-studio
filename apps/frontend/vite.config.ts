import { fileURLToPath } from 'node:url';
import generouted from '@generouted/react-router/plugin';
import react from '@vitejs/plugin-react';
import dotenv from 'dotenv';
import { defineConfig, type Plugin } from 'vite';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

// Явно IPv4: на Windows Node резолвит localhost в ::1, и Vite слушал бы только IPv6 —
// браузеры, которые идут на 127.0.0.1 (например, Firefox), не подключаются.
const HOST = '127.0.0.1';
const PORT = Number(process.env.FRONTEND_PORT ?? 5000);

// В dev и preview /api проксируется на бэкенд, в prod фронт и API живут на одном origin (nginx).
// xfwd: бэкенд видит IP клиента в X-Forwarded-For (журнал, блокировка по IP)
const apiProxy = {
  '/api': { target: `http://${HOST}:${process.env.BACKEND_PORT ?? 5500}`, xfwd: true },
};

// Политика для собранного приложения. В dev её нет: Vite вставляет inline-скрипты для HMR.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  // antd (CSS-in-JS) вставляет стили в <style> и style-атрибуты
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  // страницу нельзя встроить в чужой frame (clickjacking)
  'X-Frame-Options': 'DENY',
  // в URL страницы регистрации — токен ссылки: он не должен уходить в Referer
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const CHARSET_META = '<meta charset="UTF-8" />';

/**
 * CSP в собранный index.html: действует, даже если сервер статики не выставил заголовок.
 * Сразу после charset — до первого скрипта, иначе политика его бы не покрыла.
 */
const contentSecurityPolicyMeta = (): Plugin => ({
  name: 'content-security-policy-meta',
  apply: 'build',
  transformIndexHtml: (html) => {
    if (!html.includes(CHARSET_META))
      throw new Error(`index.html: не найден ${CHARSET_META} — некуда вставить CSP`);

    return html.replace(
      CHARSET_META,
      `${CHARSET_META}\n    <meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`,
    );
  },
});

export default defineConfig({
  plugins: [
    react(),
    generouted({ output: './src/router/router.ts', format: false }),
    contentSecurityPolicyMeta(),
  ],
  resolve: {
    alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: HOST,
    port: PORT,
    strictPort: true,
    proxy: apiProxy,
    headers: SECURITY_HEADERS,
  },
  preview: {
    host: HOST,
    port: 4173,
    strictPort: true,
    proxy: apiProxy,
    // frame-ancestors работает только в заголовке, не в <meta>
    headers: {
      ...SECURITY_HEADERS,
      'Content-Security-Policy': `${CONTENT_SECURITY_POLICY}; frame-ancestors 'none'`,
    },
  },
});
