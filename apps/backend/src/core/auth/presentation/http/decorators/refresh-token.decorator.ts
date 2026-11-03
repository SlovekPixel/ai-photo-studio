import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { REFRESH_COOKIE_NAME } from '~/core/auth/presentation/http/constants/refresh-cookie';

/** Refresh-токен из httpOnly cookie или undefined. */
export const RefreshToken = createParamDecorator(
  (_: unknown, context: ExecutionContext): string | undefined => {
    const value: unknown = context.switchToHttp().getRequest<Request>().cookies?.[
      REFRESH_COOKIE_NAME
    ];

    return typeof value === 'string' && value ? value : undefined;
  },
);
