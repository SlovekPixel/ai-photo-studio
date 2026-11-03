import { Throttle } from '@nestjs/throttler';
import { AUTH_RATE_LIMIT } from '~/core/rate-limit/application/constants/rate-limit';

/** Строгий лимит для открытых эндпоинтов с проверкой секрета: вход, регистрация по ссылке. */
export const AuthRateLimit = () => Throttle({ default: AUTH_RATE_LIMIT });
