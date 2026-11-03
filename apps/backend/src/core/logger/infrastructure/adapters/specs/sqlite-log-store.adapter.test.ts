import type { LogsQueryType } from 'types/logs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type { NewLogEntryType } from '~/core/logger/application/ports/log-store.port';
import { SqliteLogStoreAdapter } from '~/core/logger/infrastructure/adapters/sqlite-log-store.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-10-25T12:00:00.000Z');

const at = (offsetHours: number) => new Date(NOW + offsetHours * HOUR).toISOString();

const entry = (overrides: Partial<NewLogEntryType> = {}): NewLogEntryType => ({
  timestamp: at(0),
  level: 'log',
  message: 'GET /api/auth/me 200 2ms',
  ...overrides,
});

const query = (overrides: Partial<LogsQueryType> = {}): LogsQueryType => ({
  page: 1,
  pageSize: 20,
  sort: 'desc',
  ...overrides,
});

describe('SqliteLogStoreAdapter', () => {
  let database: SqliteDatabase;
  let store: SqliteLogStoreAdapter;

  const messages = async (overrides: Partial<LogsQueryType> = {}) =>
    (await store.findPage(query(overrides))).items.map(({ message }) => message);

  beforeEach(() => {
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
    store = new SqliteLogStoreAdapter(database);
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('Должен сохранять запись со всеми полями и отдавать её обратно', async () => {
    await store.save(
      entry({
        level: 'warn',
        context: 'HTTP',
        method: 'POST',
        path: '/api/auth/login',
        statusCode: 401,
        ip: '10.0.0.1',
        comment: 'Неверный логин или пароль',
        durationMs: 3,
      }),
    );

    await expect(store.findPage(query())).resolves.toEqual({
      total: 1,
      items: [
        {
          id: 1,
          timestamp: at(0),
          level: 'warn',
          context: 'HTTP',
          message: 'GET /api/auth/me 200 2ms',
          method: 'POST',
          path: '/api/auth/login',
          statusCode: 401,
          ip: '10.0.0.1',
          comment: 'Неверный логин или пароль',
          durationMs: 3,
        },
      ],
    });
  });

  it('Должен не возвращать пустые поля как null', async () => {
    await store.save(entry());

    const { items } = await store.findPage(query());

    expect(JSON.stringify(items[0])).not.toContain('null');
  });

  describe('Страницы и сортировка', () => {
    beforeEach(async () => {
      // время намеренно не совпадает с порядком вставки
      await store.save(entry({ message: 'вторая', timestamp: at(-2) }));
      await store.save(entry({ message: 'первая', timestamp: at(-3) }));
      await store.save(entry({ message: 'третья', timestamp: at(-1) }));
    });

    it('Должен сортировать по времени: новые первыми или старые первыми', async () => {
      await expect(messages()).resolves.toEqual(['третья', 'вторая', 'первая']);
      await expect(messages({ sort: 'asc' })).resolves.toEqual(['первая', 'вторая', 'третья']);
    });

    it('Должен отдавать страницу и общее количество под фильтрами', async () => {
      const second = await store.findPage(query({ page: 2, pageSize: 2 }));

      expect(second.total).toBe(3);
      expect(second.items.map(({ message }) => message)).toEqual(['первая']);
    });

    it('Должен фильтровать по периоду «с» и «до» включительно', async () => {
      await expect(messages({ from: at(-2) })).resolves.toEqual(['третья', 'вторая']);
      await expect(messages({ to: at(-2) })).resolves.toEqual(['вторая', 'первая']);
      await expect(messages({ from: at(-2), to: at(-2) })).resolves.toEqual(['вторая']);
    });
  });

  describe('Поиск', () => {
    beforeEach(async () => {
      await store.save(
        entry({
          message: 'POST /api/auth/login 401 3ms',
          path: '/api/auth/login',
          statusCode: 401,
          ip: '10.0.0.7',
          comment: 'Неверный логин или пароль: Неудачная попытка 1 из 3',
        }),
      );
      await store.save(
        entry({
          level: 'warn',
          context: 'Security',
          message: 'IP 10.0.0.9 заблокирован на 10 мин.',
          ip: '10.0.0.9',
        }),
      );
      await store.save(entry({ message: 'GET /api/logs 200 4ms', path: '/api/logs' }));
    });

    it('Должен искать подстроку без учёта регистра, в том числе по-русски', async () => {
      await expect(messages({ search: 'НЕВЕРНЫЙ ЛОГИН' })).resolves.toEqual([
        'POST /api/auth/login 401 3ms',
      ]);
      await expect(messages({ search: 'заблокирован' })).resolves.toEqual([
        'IP 10.0.0.9 заблокирован на 10 мин.',
      ]);
    });

    it('Должен искать по пути, IP, источнику и статусу', async () => {
      await expect(messages({ search: '/api/logs' })).resolves.toEqual(['GET /api/logs 200 4ms']);
      await expect(messages({ search: '10.0.0.7' })).resolves.toHaveLength(1);
      await expect(messages({ search: 'security' })).resolves.toHaveLength(1);
      await expect(messages({ search: '401' })).resolves.toHaveLength(1);
    });

    it('Должен воспринимать спецсимволы буквально', async () => {
      await expect(messages({ search: '%' })).resolves.toEqual([]);
      await expect(messages({ search: '_' })).resolves.toEqual([]);
    });

    it('Должен сочетать поиск с другими фильтрами и считать total под ними', async () => {
      const page = await store.findPage(query({ search: '10.0.0', level: 'warn' }));

      expect(page.total).toBe(1);
      expect(page.items[0]?.context).toBe('Security');
    });
  });

  it('Должен удалять только записи старше границы', async () => {
    await store.save(entry({ message: 'старая', timestamp: at(-37) }));
    await store.save(entry({ message: 'свежая', timestamp: at(-35) }));

    await expect(store.deleteOlderThan(new Date(NOW - 36 * HOUR))).resolves.toBe(1);
    await expect(messages()).resolves.toEqual(['свежая']);
  });

  it('Должен молча пропускать запись после закрытия БД (остановка приложения)', async () => {
    database.onModuleDestroy();

    await expect(store.save(entry())).resolves.toBeUndefined();
  });
});
