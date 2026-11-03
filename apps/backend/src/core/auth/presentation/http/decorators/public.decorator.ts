import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Открывает эндпоинт без сессии. Всё остальное закрыто глобальным SessionAuthGuard. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
