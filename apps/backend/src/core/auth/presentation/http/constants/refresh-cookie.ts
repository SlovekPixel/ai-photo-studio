import type { CookieOptions } from 'express';

export const REFRESH_COOKIE_NAME = 'refresh_token';

export const REFRESH_COOKIE_OPTIONS = {
  // JS на фронте refresh-токен не видит — XSS не может его украсть
  httpOnly: true,
  // SPA и API на одном origin: strict полностью закрывает CSRF
  sameSite: 'strict',
  secure: import.meta.env.PROD,
  // cookie уходит только в эндпоинты авторизации, а не с каждым запросом к API
  path: '/api/auth',
} as const satisfies CookieOptions;
