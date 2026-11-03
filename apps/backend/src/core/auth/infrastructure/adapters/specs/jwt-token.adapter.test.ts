import { JwtService } from '@nestjs/jwt';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JwtTokenAdapter } from '~/core/auth/infrastructure/adapters/jwt-token.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const ACCESS_SECRET = 'a'.repeat(32);
const REFRESH_SECRET = 'r'.repeat(32);

const accessPayload = { sub: 'admin', sid: 'sid' };
const refreshPayload = { sid: 'sid', jti: 'jti' };
const inOneHour = () => new Date(Date.now() + 3_600_000);

describe('JwtTokenAdapter', () => {
  const jwt = new JwtService();
  const adapter = new JwtTokenAdapter(
    jwt,
    createConfigStub({ JWT_ACCESS_SECRET: ACCESS_SECRET, JWT_REFRESH_SECRET: REFRESH_SECRET }),
  );

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Должен подписывать и проверять access и refresh', async () => {
    const access = await adapter.signAccess(accessPayload, inOneHour());
    const refresh = await adapter.signRefresh(refreshPayload, inOneHour());

    await expect(adapter.verifyAccess(access)).resolves.toEqual(accessPayload);
    await expect(adapter.verifyRefresh(refresh)).resolves.toEqual(refreshPayload);
  });

  it('Должен ставить exp из переданной даты', async () => {
    const expiresAt = new Date('2030-01-01T00:00:00.000Z');
    const token = await adapter.signAccess(accessPayload, expiresAt);

    expect(jwt.decode(token)).toMatchObject({ exp: expiresAt.getTime() / 1000 });
  });

  it('Должен не принимать refresh как access и наоборот', async () => {
    const access = await adapter.signAccess(accessPayload, inOneHour());
    const refresh = await adapter.signRefresh(refreshPayload, inOneHour());

    await expect(adapter.verifyAccess(refresh)).resolves.toBeNull();
    await expect(adapter.verifyRefresh(access)).resolves.toBeNull();
  });

  it('Должен отклонять истёкший токен', async () => {
    vi.useFakeTimers();
    const token = await adapter.signAccess(accessPayload, new Date(Date.now() + 60_000));

    vi.advanceTimersByTime(60_000);

    await expect(adapter.verifyAccess(token)).resolves.toBeNull();
  });

  it('Должен отклонять подделанный токен', async () => {
    const token = await adapter.signAccess(accessPayload, inOneHour());
    const [header, , signature] = token.split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ sub: 'root', sid: 'sid' })).toString(
      'base64url',
    );

    await expect(
      adapter.verifyAccess(`${header}.${forgedPayload}.${signature}`),
    ).resolves.toBeNull();
    await expect(adapter.verifyAccess('not-a-jwt')).resolves.toBeNull();
  });

  it('Должен отклонять токен с правильной подписью, но чужим payload', async () => {
    const token = await jwt.signAsync({ user: 'admin' }, { secret: ACCESS_SECRET, expiresIn: 60 });

    await expect(adapter.verifyAccess(token)).resolves.toBeNull();
  });
});
