import { z } from 'zod';

/** Стандартные сообщения zod — на русском, как и все тексты ошибок API. */
export const configureZod = () => {
  z.config(z.locales.ru());
};
