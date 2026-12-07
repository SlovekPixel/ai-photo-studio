import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';
import type { AdminPasswordService } from '~/core/auth/application/services/admin-password.service';

const activeAdmin = mock<AdminPasswordService>({ isCurrent: () => true });
import {
  REFRESH_REUSE_GRACE_MS,
  SessionService,
} from '~/core/auth/application/services/session.service';
import type { SessionType } from '~/core/auth/domain/types/session.type';
import { InMemorySessionStore } from '~/core/auth/specs/in-memory-session-store';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const IDLE_TIMEOUT = 15 * 60_000;
const MAX_LIFETIME = 60 * 60_000;

const user = { id: 'admin', login: 'admin', isAdmin: true };

describe('SessionService', () => {
  let store: InMemorySessionStore;
  let service: SessionService;

  /**
   * Следующее чтение сессии вернёт то, что было до действия, а само действие выполнится сразу после чтения:
   * так параллельный запрос вклинивается между чтением и записью.
   */
  const interleaveAfterNextRead = (action: () => Promise<unknown>) => {
    const findById = store.findById.bind(store);

    vi.spyOn(store, 'findById').mockImplementationOnce(async (id) => {
      const found = await findById(id);
      await action();

      return found;
    });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    store = new InMemorySessionStore();
    service = new SessionService(
      store,
      createConfigStub({ SESSION_IDLE_TIMEOUT: IDLE_TIMEOUT, SESSION_MAX_LIFETIME: MAX_LIFETIME }),
      activeAdmin,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Проверка и продление', () => {
    it('Должен находить только что созданную сессию', async () => {
      const session = await service.create(user);

      await expect(service.validate(session.id)).resolves.toMatchObject({ id: session.id, user });
    });

    it('Должен продлевать сессию при активности', async () => {
      const session = await service.create(user);

      vi.advanceTimersByTime(IDLE_TIMEOUT - 1_000);
      await expect(service.validate(session.id)).resolves.not.toBeNull();

      vi.advanceTimersByTime(IDLE_TIMEOUT - 1_000);
      await expect(service.validate(session.id)).resolves.not.toBeNull();
    });

    it('Должен отклонять и удалять сессию после простоя', async () => {
      const session = await service.create(user);

      vi.advanceTimersByTime(IDLE_TIMEOUT);

      await expect(service.validate(session.id)).resolves.toBeNull();
      await expect(store.findById(session.id)).resolves.toBeNull();
    });

    it('Должен обрывать сессию ровно по максимальному сроку, даже при постоянной активности', async () => {
      const session = await service.create(user);

      for (
        let elapsed = 0;
        elapsed < MAX_LIFETIME - IDLE_TIMEOUT / 2;
        elapsed += IDLE_TIMEOUT / 2
      ) {
        vi.advanceTimersByTime(IDLE_TIMEOUT / 2);
        await expect(service.validate(session.id)).resolves.not.toBeNull();
      }

      vi.setSystemTime(session.createdAt + MAX_LIFETIME - 1);
      await expect(service.validate(session.id)).resolves.not.toBeNull();

      vi.setSystemTime(session.createdAt + MAX_LIFETIME);
      await expect(service.validate(session.id)).resolves.toBeNull();
    });

    it('Должен отзывать сессию', async () => {
      const session = await service.create(user);

      await service.revoke(session.id);

      await expect(service.validate(session.id)).resolves.toBeNull();
    });

    it('Должен вытеснять самые старые сессии пользователя сверх лимита', async () => {
      const limited = new SessionService(
        store,
        createConfigStub({ SESSION_MAX_PER_USER: 2 }),
        activeAdmin,
      );
      const maria = { id: 'maria-id', login: 'maria', isAdmin: false };
      const first = await limited.create(maria);
      const second = await limited.create(maria);
      const admin = await limited.create(user);

      const third = await limited.create(maria);

      await expect(store.findById(first.id)).resolves.toBeNull();
      await expect(store.findByUserId(maria.id)).resolves.toEqual([second, third]);
      // чужие сессии в лимит не входят
      await expect(store.findById(admin.id)).resolves.not.toBeNull();
    });

    it('Должен отзывать все сессии пользователя и не трогать чужие', async () => {
      const maria = { id: 'maria-id', login: 'maria', isAdmin: false };
      const laptop = await service.create(maria);
      const phone = await service.create(maria);
      const admin = await service.create(user);

      await expect(service.revokeAllForUser(maria.id)).resolves.toBe(2);

      await expect(service.validate(laptop.id)).resolves.toBeNull();
      await expect(service.validate(phone.id)).resolves.toBeNull();
      await expect(service.validate(admin.id)).resolves.not.toBeNull();
    });

    it('Должен хранить сессию до конца простоя, но не дольше максимального срока', async () => {
      const session = await service.create(user);
      expect(store.getExpiresAt(session.id)).toEqual(new Date(session.createdAt + IDLE_TIMEOUT));

      vi.advanceTimersByTime(IDLE_TIMEOUT - 1_000);
      await service.validate(session.id);
      expect(store.getExpiresAt(session.id)).toEqual(new Date(Date.now() + IDLE_TIMEOUT));

      // активность держит сессию, пока до максимального срока не останется меньше простоя
      while (Date.now() + IDLE_TIMEOUT < session.createdAt + MAX_LIFETIME) {
        vi.advanceTimersByTime(IDLE_TIMEOUT / 2);
        await service.validate(session.id);
      }
      await service.rotateRefreshToken(session.id, session.refreshTokenId);
      expect(store.getExpiresAt(session.id)).toEqual(new Date(session.createdAt + MAX_LIFETIME));
    });

    it('Должен не воскрешать сессию, отозванную, пока шла проверка', async () => {
      const session = await service.create(user);
      interleaveAfterNextRead(() => service.revoke(session.id));

      await expect(service.validate(session.id)).resolves.toBeNull();
      await expect(store.findById(session.id)).resolves.toBeNull();
    });

    it('Должен не затирать продлением активности параллельную ротацию refresh-токена', async () => {
      const session = await service.create(user);
      let rotated: SessionType | null = null;
      interleaveAfterNextRead(async () => {
        rotated = await service.rotateRefreshToken(session.id, session.refreshTokenId);
      });

      await expect(service.validate(session.id)).resolves.not.toBeNull();

      expect(rotated).not.toBeNull();
      await expect(store.findById(session.id)).resolves.toMatchObject({
        refreshTokenId: rotated!.refreshTokenId,
      });
    });

    it('Должен считать окончание сессии от момента входа', async () => {
      const session = await service.create(user);

      expect(service.getExpiresAt(session)).toEqual(new Date(session.createdAt + MAX_LIFETIME));
    });
  });

  describe('Ротация refresh-токена', () => {
    it('Должен выдавать новый refresh-токен и продлевать сессию', async () => {
      const session = await service.create(user);
      vi.advanceTimersByTime(IDLE_TIMEOUT - 1_000);

      const rotated = await service.rotateRefreshToken(session.id, session.refreshTokenId);

      expect(rotated?.refreshTokenId).toBeDefined();
      expect(rotated?.refreshTokenId).not.toBe(session.refreshTokenId);
      expect(rotated?.lastActivityAt).toBe(Date.now());
    });

    it('Должен не продлевать сессию дальше максимального срока', async () => {
      const session = await service.create(user);
      vi.setSystemTime(session.createdAt + MAX_LIFETIME);

      await expect(
        service.rotateRefreshToken(session.id, session.refreshTokenId),
      ).resolves.toBeNull();
    });

    it('Должен принимать предыдущий токен в grace-окне (параллельная вкладка) без новой ротации', async () => {
      const session = await service.create(user);
      const rotated = await service.rotateRefreshToken(session.id, session.refreshTokenId);

      vi.advanceTimersByTime(REFRESH_REUSE_GRACE_MS - 1_000);
      const parallel = await service.rotateRefreshToken(session.id, session.refreshTokenId);

      expect(parallel?.refreshTokenId).toBe(rotated?.refreshTokenId);
    });

    it('Должен отзывать сессию при повторе старого токена после grace-окна', async () => {
      const session = await service.create(user);
      const rotated = await service.rotateRefreshToken(session.id, session.refreshTokenId);

      vi.advanceTimersByTime(REFRESH_REUSE_GRACE_MS);

      await expect(
        service.rotateRefreshToken(session.id, session.refreshTokenId),
      ).resolves.toBeNull();
      // украденный токен утянул за собой и легитимный — сессии больше нет
      await expect(
        service.rotateRefreshToken(session.id, rotated!.refreshTokenId),
      ).resolves.toBeNull();
      await expect(service.validate(session.id)).resolves.toBeNull();
    });

    it('Должен выдавать обеим вкладкам один и тот же новый токен при одновременном refresh', async () => {
      const session = await service.create(user);
      let parallel: SessionType | null = null;
      interleaveAfterNextRead(async () => {
        parallel = await service.rotateRefreshToken(session.id, session.refreshTokenId);
      });

      const rotated = await service.rotateRefreshToken(session.id, session.refreshTokenId);

      expect(rotated?.refreshTokenId).toBeDefined();
      expect(rotated?.refreshTokenId).toBe(parallel!.refreshTokenId);
      // сессия жива: следующий refresh полученным токеном проходит
      await expect(
        service.rotateRefreshToken(session.id, rotated!.refreshTokenId),
      ).resolves.not.toBeNull();
    });

    it('Должен отзывать сессию при неизвестном токене', async () => {
      const session = await service.create(user);

      await expect(service.rotateRefreshToken(session.id, 'forged')).resolves.toBeNull();
      await expect(service.validate(session.id)).resolves.toBeNull();
    });
  });
});
