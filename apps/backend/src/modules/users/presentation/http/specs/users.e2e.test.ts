import type { NestExpressApplication } from '@nestjs/platform-express';
import type { LogsPageType } from 'types/logs';
import type { CreatedInviteType, InvitesListType, UsersListType, UserType } from 'types/users';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, createTestApp } from '~/shared/test-utils/create-test-app';

const ADMIN = { login: 'admin', password: 'admin' };
const PASSWORD = 'secret-password';
const FIVE_MINUTES = 5 * 60_000;

describe('Users API (e2e)', () => {
  let app: NestExpressApplication;
  let adminToken: string;
  const adminIp = '10.3.0.1';

  const asAdmin = () => {
    const http = createClient(app, adminIp);
    const auth = `Bearer ${adminToken}`;

    return {
      get: (url: string) => http.get(url).set('Authorization', auth),
      post: (url: string) => http.post(url).set('Authorization', auth),
      delete: (url: string) => http.delete(url).set('Authorization', auth),
    };
  };

  const login = (credentials: { login: string; password: string }) =>
    createClient(app).post('/api/auth/login').send(credentials);

  const createInvite = (nick: string, description = `Описание ${nick}`) =>
    asAdmin().post('/api/invites').send({ login: nick, description });

  const register = (token: string, password = PASSWORD, passwordConfirm = password) =>
    createClient(app).post('/api/registration').send({ token, password, passwordConfirm });

  /** Ссылка → регистрация → вход. Возвращает access-токен пользователя и его запись. */
  const createUser = async (nick: string) => {
    const { token } = (await createInvite(nick)).body as CreatedInviteType;
    await register(token);

    const accessToken: string = (await login({ login: nick, password: PASSWORD })).body.accessToken;
    const user = (await getUsers()).items.find((item) => item.login === nick)!;

    return { accessToken, user };
  };

  const getUsers = async () => (await asAdmin().get('/api/users')).body as UsersListType;
  const getInvites = async () => (await asAdmin().get('/api/invites')).body as InvitesListType;

  const me = (accessToken: string) =>
    createClient(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);

  beforeAll(async () => {
    app = await createTestApp();
    adminToken = (await createClient(app, adminIp).post('/api/auth/login').send(ADMIN)).body
      .accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Регистрация по ссылке', () => {
    it('Должен выдавать ссылку на 5 минут, по ней — регистрировать, и пускать нового пользователя', async () => {
      const created = await createInvite('maria', 'Мария, ретушёр');
      const { token, invite } = created.body as CreatedInviteType;

      expect(created.status).toBe(201);
      expect(invite).toMatchObject({ login: 'maria', description: 'Мария, ретушёр' });
      expect(Date.parse(invite.expiresAt) - Date.parse(invite.createdAt)).toBe(FIVE_MINUTES);

      const preview = await createClient(app).post('/api/registration/check').send({ token });
      expect(preview.status).toBe(200);
      expect(preview.body).toEqual({ login: 'maria', expiresAt: invite.expiresAt });

      const registered = await register(token);
      expect(registered.status).toBe(201);
      expect(registered.body).toEqual({ login: 'maria' });

      const loggedIn = await login({ login: 'maria', password: PASSWORD });
      expect(loggedIn.status).toBe(200);
      expect(loggedIn.body.user).toEqual({
        id: expect.any(String),
        login: 'maria',
        isAdmin: false,
      });

      const maria = (await getUsers()).items.find(({ login: nick }) => nick === 'maria');
      expect(maria).toEqual({
        id: loggedIn.body.user.id,
        login: 'maria',
        description: 'Мария, ретушёр',
        isAdmin: false,
        createdAt: expect.any(String),
        lastLoginAt: expect.any(String),
        disabledAt: null,
      });
    });

    it('Должен сжигать ссылку после регистрации', async () => {
      const { token } = (await createInvite('once')).body as CreatedInviteType;
      await register(token);

      const again = await register(token, 'another-password');
      const preview = await createClient(app).post('/api/registration/check').send({ token });

      expect(again.status).toBe(404);
      expect(again.body).toMatchObject({ message: 'Ссылка недействительна или устарела' });
      expect(preview.status).toBe(404);
      expect((await getInvites()).items.map(({ login: nick }) => nick)).not.toContain('once');
    });

    it('Должен проверять пароль и его повтор', async () => {
      const { token } = (await createInvite('weak')).body as CreatedInviteType;

      const mismatch = await register(token, PASSWORD, `${PASSWORD}!`);
      const short = await register(token, '1234567');

      expect(mismatch.status).toBe(400);
      expect(mismatch.body.details).toContain('passwordConfirm: Пароли не совпадают');
      expect(short.status).toBe(400);
      expect(short.body.details).toContain('password: Пароль — не короче 8 символов');
      // неудачные попытки ссылку не сжигают
      expect((await register(token)).status).toBe(201);
    });

    it('Должен отвечать 404 на выдуманный токен', async () => {
      const response = await createClient(app)
        .post('/api/registration/check')
        .send({ token: 'made-up-token' });

      expect(response.status).toBe(404);
    });
  });

  describe('Ник', () => {
    it.each(['admin', 'Admin', 'ADMIN'])('Должен не выдавать ссылку на ник %s', async (nick) => {
      const response = await createInvite(nick);

      expect(response.status).toBe(400);
      expect(response.body.details).toContain('login: Этот ник зарезервирован');
    });

    it('Должен не выдавать ссылку на занятый ник и на ник с действующей ссылкой', async () => {
      await createUser('taken');
      await createInvite('pending');

      const taken = await createInvite('TAKEN');
      const pending = await createInvite('Pending');

      expect(taken.status).toBe(409);
      expect(taken.body.message).toBe('Пользователь с таким ником уже есть');
      expect(pending.status).toBe(409);
      expect(pending.body.message).toBe('На этот ник уже есть действующая ссылка');

      await asAdmin().delete('/api/invites/pending');
    });

    it('Должен требовать описание и латинский ник', async () => {
      const noDescription = await createInvite('nodesc', '   ');
      const cyrillic = await createInvite('мария');

      expect(noDescription.status).toBe(400);
      expect(noDescription.body.details).toContain('description: Введите описание');
      expect(cyrillic.status).toBe(400);
      expect(cyrillic.body.details).toContain('login: Только латинские буквы');
    });
  });

  describe('Доступ', () => {
    it('Должен пускать к управлению пользователями только администратора', async () => {
      const { accessToken } = await createUser('regular');
      const asRegular = (url: string) =>
        createClient(app).get(url).set('Authorization', `Bearer ${accessToken}`);

      expect((await createClient(app).get('/api/users')).status).toBe(401);
      expect((await asRegular('/api/users')).status).toBe(403);
      expect((await asRegular('/api/invites')).status).toBe(403);
      expect(
        (
          await createClient(app)
            .post('/api/invites')
            .set('Authorization', `Bearer ${accessToken}`)
            .send({ login: 'hacker', description: 'self-invite' })
        ).status,
      ).toBe(403);
    });
  });

  describe('Блокировка и удаление', () => {
    it('Должен при блокировке сразу обрывать сессии и не пускать, а разблокировка — возвращать доступ', async () => {
      const { accessToken, user } = await createUser('ivan');
      expect((await me(accessToken)).status).toBe(200);

      const disabled = await asAdmin().post(`/api/users/${user.id}/disable`);
      expect(disabled.status).toBe(200);
      expect((disabled.body as UserType).disabledAt).toEqual(expect.any(String));

      // access-токен ещё не истёк, но сессии больше нет
      expect((await me(accessToken)).status).toBe(401);

      const blockedLogin = await login({ login: 'ivan', password: PASSWORD });
      expect(blockedLogin.status).toBe(403);
      expect(blockedLogin.body.message).toBe('Учётная запись заблокирована администратором');

      const enabled = await asAdmin().post(`/api/users/${user.id}/enable`);
      expect(enabled.status).toBe(200);
      expect((enabled.body as UserType).disabledAt).toBeNull();
      expect((await login({ login: 'ivan', password: PASSWORD })).status).toBe(200);
    });

    it('Должен при удалении обрывать сессии, убирать из БД и освобождать ник', async () => {
      const { accessToken, user } = await createUser('olga');

      expect((await asAdmin().delete(`/api/users/${user.id}`)).status).toBe(204);

      expect((await me(accessToken)).status).toBe(401);
      expect((await login({ login: 'olga', password: PASSWORD })).status).toBe(401);
      expect((await getUsers()).items.map(({ login: nick }) => nick)).not.toContain('olga');
      expect((await asAdmin().delete(`/api/users/${user.id}`)).status).toBe(404);

      expect((await createInvite('olga')).status).toBe(201);
      await asAdmin().delete('/api/invites/olga');
    });

    it('Должен отвечать 400 на кривой ID', async () => {
      expect((await asAdmin().post('/api/users/not-a-uuid/disable')).status).toBe(400);
    });

    it('Должен показывать администратора первым, но не давать его заблокировать или удалить', async () => {
      const [first] = (await getUsers()).items;

      expect(first).toEqual({
        id: ADMIN.login,
        login: ADMIN.login,
        description: 'Администратор',
        isAdmin: true,
        createdAt: null,
        lastLoginAt: null,
        disabledAt: null,
      });
      // его ID — ник, а не UUID учётной записи: такие запросы не проходят проверку
      expect((await asAdmin().post(`/api/users/${ADMIN.login}/disable`)).status).toBe(400);
      expect((await asAdmin().delete(`/api/users/${ADMIN.login}`)).status).toBe(400);
    });
  });

  describe('Ссылки', () => {
    it('Должен показывать действующие ссылки без токенов и отзывать их', async () => {
      const { token } = (await createInvite('petr')).body as CreatedInviteType;

      const listed = (await getInvites()).items.find(({ login: nick }) => nick === 'petr');
      expect(listed).toEqual({
        login: 'petr',
        description: 'Описание petr',
        createdAt: expect.any(String),
        expiresAt: expect.any(String),
      });

      expect((await asAdmin().delete('/api/invites/PETR')).status).toBe(204);
      expect((await asAdmin().delete('/api/invites/petr')).status).toBe(404);
      expect((await createClient(app).post('/api/registration/check').send({ token })).status).toBe(
        404,
      );
    });

    it('Должен держать одновременно только одну действующую ссылку', async () => {
      expect((await createInvite('first')).status).toBe(201);

      const second = await createInvite('second');
      expect(second.status).toBe(409);
      expect(second.body).toMatchObject({
        message: 'Уже есть действующая ссылка-приглашение',
        details: 'Новую можно создать, когда текущую используют, она истечёт или вы её отзовёте',
      });

      // отзыв освобождает место для новой ссылки
      await asAdmin().delete('/api/invites/first');
      expect((await createInvite('second')).status).toBe(201);
      await asAdmin().delete('/api/invites/second');
    });

    it('Должен не пропускать вторую ссылку и при одновременных запросах', async () => {
      const responses = await Promise.all(
        ['race1', 'race2', 'race3'].map((nick) => createInvite(nick)),
      );
      const created = responses.filter(({ status }) => status === 201);

      expect(created).toHaveLength(1);
      expect(responses.filter(({ status }) => status === 409)).toHaveLength(2);
      expect((await getInvites()).items).toHaveLength(1);

      await asAdmin().delete(
        `/api/invites/${(created[0]!.body as CreatedInviteType).invite.login}`,
      );
    });
  });

  describe('Журнал', () => {
    it('Должен писать действия администратора в журнал, а токен ссылки — нет', async () => {
      const { token } = (await createInvite('logged')).body as CreatedInviteType;
      await register(token);

      const search = async (text: string) =>
        (
          await asAdmin()
            .get(`/api/logs?search=${encodeURIComponent(text)}`)
            .then(({ body }) => body as LogsPageType)
        ).items;

      expect(await search('Ссылка-приглашение: logged')).toHaveLength(1);
      expect(await search('Регистрация: logged')).toHaveLength(1);
      // подстрока находит и «Разблокировку»; новые записи — первыми
      expect((await search('блокировка: ivan')).map(({ comment }) => comment)).toEqual([
        'Разблокировка: ivan',
        'Блокировка: ivan',
      ]);
      expect(await search(token)).toHaveLength(0);
    });
  });

  describe('Лимит', () => {
    it('Должен пускать не больше 10 пользователей, считая администратора и ссылку', async () => {
      // в списке и администратор: он + пользователи + 1 ссылка = 10, последнее место занимает ссылка
      const usersCount = (await getUsers()).items.length;
      const fillers = Array.from({ length: 9 - usersCount }, (_, index) => `filler${index}`);
      for (const nick of fillers) await createUser(nick);

      const lastSlot = await createInvite('last');
      expect(lastSlot.status).toBe(201);
      await register((lastSlot.body as CreatedInviteType).token);

      const overLimit = await createInvite('extra');
      expect(overLimit.status).toBe(409);
      expect(overLimit.body).toMatchObject({
        message: 'Достигнут лимит: 10 пользователей, включая администратора',
        details: 'Удалите пользователя или отзовите неиспользованную ссылку',
      });

      // удалённый пользователь освобождает место
      const { id } = (await getUsers()).items.find(({ login: nick }) => nick === 'last')!;
      await asAdmin().delete(`/api/users/${id}`);
      expect((await createInvite('extra')).status).toBe(201);
    });
  });
});
