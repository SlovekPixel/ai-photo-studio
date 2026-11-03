import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { SessionType } from '~/core/auth/domain/types/session.type';
import { IsAdminGuard } from '~/core/auth/presentation/http/guards/is-admin.guard';

const sessionOf = (login: string, isAdmin: boolean): SessionType => ({
  id: 'sid',
  user: { id: login, login, isAdmin },
  refreshTokenId: 'jti',
  createdAt: 0,
  lastActivityAt: 0,
});

const contextWith = (authSession?: SessionType) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ authSession }) }),
  }) as unknown as ExecutionContext;

describe('IsAdminGuard', () => {
  const guard = new IsAdminGuard();

  it('Должен пускать администратора', () => {
    expect(guard.canActivate(contextWith(sessionOf('admin', true)))).toBe(true);
  });

  it('Должен отвечать 403 обычному пользователю', () => {
    expect(() => guard.canActivate(contextWith(sessionOf('editor', false)))).toThrow(
      new ForbiddenException('Доступно только администратору'),
    );
  });

  it('Должен отвечать 403 без сессии', () => {
    expect(() => guard.canActivate(contextWith())).toThrow(ForbiddenException);
  });
});
