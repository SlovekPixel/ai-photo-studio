import { z } from 'zod';

// Payload проверяется схемой и после проверки подписи: в токене только то, что ждёт код

export const accessTokenPayloadSchema = z.object({
  /** ID пользователя */
  sub: z.string().min(1),
  /** ID серверной сессии */
  sid: z.string().min(1),
});

export const refreshTokenPayloadSchema = z.object({
  sid: z.string().min(1),
  /** ID конкретного refresh-токена, сверяется с SessionType.refreshTokenId */
  jti: z.string().min(1),
});

export type AccessTokenPayloadType = z.infer<typeof accessTokenPayloadSchema>;
export type RefreshTokenPayloadType = z.infer<typeof refreshTokenPayloadSchema>;
