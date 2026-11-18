import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { InviteType, UserType } from 'types/users';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '~/pages/(auth)/_store';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as usersApi from '../_api';

vi.mock('../_api', () => ({
  getUsers: vi.fn(),
  disableUser: vi.fn(),
  enableUser: vi.fn(),
  deleteUser: vi.fn(),
  getInvites: vi.fn(),
  createInvite: vi.fn(),
  revokeInvite: vi.fn(),
}));

const FIVE_MINUTES = 5 * 60_000;

const user = (login: string, overrides: Partial<UserType> = {}): UserType => ({
  id: `${login}-id`,
  login,
  description: `Описание ${login}`,
  isAdmin: false,
  createdAt: '2026-10-24T10:00:00.000Z',
  lastLoginAt: null,
  disabledAt: null,
  ...overrides,
});

// администратор из env: ID — ник, даты создания нет
const admin = user('admin', {
  id: 'admin',
  description: 'Администратор',
  isAdmin: true,
  createdAt: null,
});

const invite = (login: string): InviteType => ({
  login,
  description: `Описание ${login}`,
  createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + FIVE_MINUTES).toISOString(),
});

const maria = user('maria');
const ivan = user('ivan', {
  disabledAt: '2026-10-25T09:00:00.000Z',
  lastLoginAt: '2026-10-25T08:00:00.000Z',
});

const renderUsersPage = async () => {
  const router = renderApp('/users');
  await screen.findByRole('heading', { name: 'Пользователи' });

  return { router, user: userEvent.setup() };
};

/** Строка таблицы по нику. */
const row = (login: string) => screen.getByRole('row', { name: new RegExp(login) });

/** Кнопка подтверждения в открытом Popconfirm (в тулбаре есть кнопка с тем же текстом). */
const confirmButton = async (name: string) => {
  const buttons = await screen.findAllByRole('button', { name });

  return buttons.at(-1)!;
};

describe('Пользователи', () => {
  beforeEach(() => {
    vi.mocked(usersApi.getUsers)
      .mockReset()
      .mockResolvedValue({ items: [admin, maria, ivan] });
    vi.mocked(usersApi.getInvites).mockReset().mockResolvedValue({ items: [] });
    vi.mocked(usersApi.disableUser).mockReset();
    vi.mocked(usersApi.enableUser).mockReset();
    vi.mocked(usersApi.deleteUser).mockReset().mockResolvedValue(undefined);
    vi.mocked(usersApi.createInvite).mockReset();
    vi.mocked(usersApi.revokeInvite).mockReset().mockResolvedValue(undefined);
    localStorage.clear();
    useAuthStore.getState().setSession(createSession());
  });

  describe('Доступ', () => {
    it('Должен вести на страницу из бургер-меню администратора', async () => {
      const router = renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Открыть меню' }));
      await user.click(
        within(screen.getByRole('complementary')).getByRole('menuitem', {
          name: /Пользователи/,
        }),
      );

      expect(await screen.findByRole('heading', { name: 'Пользователи' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/users');
    });

    it('Должен возвращать обычного пользователя на главную и ничего не запрашивать', async () => {
      useAuthStore.getState().setSession(createSession({ login: 'maria', isAdmin: false }));
      const router = renderApp('/users');

      expect(await screen.findByRole('heading', { name: 'Главная' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/');
      expect(usersApi.getUsers).not.toHaveBeenCalled();
      expect(usersApi.getInvites).not.toHaveBeenCalled();
    });
  });

  describe('Таблица', () => {
    it('Должен показывать ник, описание, статус и дату создания', async () => {
      await renderUsersPage();

      expect(await screen.findByText('Описание maria')).toBeInTheDocument();
      expect(within(row('maria')).getByText('Активен')).toBeInTheDocument();
      expect(within(row('maria')).getByText('24.10.2026', { exact: false })).toBeInTheDocument();
      expect(within(row('ivan')).getByText('Заблокирован')).toBeInTheDocument();
      // последний вход приходит с бэкенда, но в таблице его не показываем
      expect(
        screen.queryByRole('columnheader', { name: 'Последний вход' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText('25.10.2026 08:00', { exact: false })).not.toBeInTheDocument();
      // администратор + 2 пользователя
      expect(screen.getByText('Мест занято: 3 из 10')).toBeInTheDocument();
    });

    it('Должен показывать администратора первым, но не давать выбрать его', async () => {
      const { user } = await renderUsersPage();

      await screen.findByText('Администратор');
      const rows = screen.getAllByRole('row');
      // строка заголовков, затем — администратор
      expect(rows[1]).toHaveTextContent(/admin.*Администратор.*Активен.*—/);
      expect(within(rows[1]!).getByRole('radio')).toBeDisabled();

      await user.click(within(rows[1]!).getByText('admin'));
      expect(screen.getByRole('button', { name: /Заблокировать/ })).toBeDisabled();
      expect(screen.getByRole('button', { name: /Удалить/ })).toBeDisabled();
    });

    it('Должен держать кнопки выключенными, пока пользователь не выбран', async () => {
      await renderUsersPage();
      await screen.findByText('maria');

      expect(screen.getByRole('button', { name: /Заблокировать/ })).toBeDisabled();
      expect(screen.getByRole('button', { name: /Разблокировать/ })).toBeDisabled();
      expect(screen.getByRole('button', { name: /Удалить/ })).toBeDisabled();
    });

    it('Должен блокировать выбранного пользователя после подтверждения в модальном окне', async () => {
      vi.mocked(usersApi.disableUser).mockResolvedValue({
        ...maria,
        disabledAt: new Date().toISOString(),
      });
      const { user } = await renderUsersPage();

      await user.click(await screen.findByText('maria'));
      expect(screen.getByRole('button', { name: /Разблокировать/ })).toBeDisabled();

      await user.click(screen.getByRole('button', { name: /Заблокировать/ }));
      // окно ищем по заголовку — antd связывает его с диалогом через aria-labelledby
      const dialog = within(await screen.findByRole('dialog', { name: 'Заблокировать maria?' }));
      expect(dialog.getByText(/сессии завершатся сразу/)).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Заблокировать' }));

      expect(usersApi.disableUser).toHaveBeenCalledWith('maria-id');
      await waitFor(() => expect(within(row('maria')).getByText('Заблокирован')).toBeVisible());
    });

    it('Должен разблокировать выбранного пользователя после подтверждения в модальном окне', async () => {
      vi.mocked(usersApi.enableUser).mockResolvedValue({ ...ivan, disabledAt: null });
      const { user } = await renderUsersPage();

      await user.click(await screen.findByText('ivan'));
      await user.click(screen.getByRole('button', { name: /Разблокировать/ }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Разблокировать ivan?' }));
      await user.click(dialog.getByRole('button', { name: 'Разблокировать' }));

      expect(usersApi.enableUser).toHaveBeenCalledWith('ivan-id');
      await waitFor(() => expect(within(row('ivan')).getByText('Активен')).toBeVisible());
    });

    it('Должен ничего не делать, если в окне нажать «Отмена»', async () => {
      const { user } = await renderUsersPage();

      await user.click(await screen.findByText('maria'));
      await user.click(screen.getByRole('button', { name: /Заблокировать/ }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Заблокировать maria?' }));
      await user.click(dialog.getByRole('button', { name: 'Отмена' }));

      expect(usersApi.disableUser).not.toHaveBeenCalled();
      expect(within(row('maria')).getByText('Активен')).toBeInTheDocument();
    });

    it('Должен удалять выбранного пользователя после подтверждения', async () => {
      const { user } = await renderUsersPage();

      await user.click(await screen.findByText('maria'));
      await user.click(screen.getByRole('button', { name: /Удалить/ }));
      await user.click(await confirmButton('Удалить'));

      expect(usersApi.deleteUser).toHaveBeenCalledWith('maria-id');
      await waitFor(() => expect(screen.queryByText('Описание maria')).not.toBeInTheDocument());
      expect(screen.getByText('Мест занято: 2 из 10')).toBeInTheDocument();
    });
  });

  describe('Ссылка-приглашение', () => {
    it('Должен создавать ссылку по нику и описанию и показывать её один раз', async () => {
      const created = invite('olga');
      vi.mocked(usersApi.createInvite).mockResolvedValue({ token: 'token-olga', invite: created });
      const { user } = await renderUsersPage();

      vi.mocked(usersApi.getInvites).mockResolvedValue({ items: [created] });
      await user.type(screen.getByLabelText('Ник'), '  olga ');
      await user.type(screen.getByLabelText('Описание'), 'Ольга, фотограф');
      await user.click(screen.getByRole('button', { name: /Создать ссылку/ }));

      expect(usersApi.createInvite).toHaveBeenCalledWith({
        login: 'olga',
        description: 'Ольга, фотограф',
      });
      expect(await screen.findByText('Ссылка для olga')).toBeInTheDocument();
      expect(screen.getByText(`${window.location.origin}/invite/token-olga`)).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(/Действует ещё (5:00|4:5\d)/);
      // ссылка заняла место, а вторую, пока она действует, не создать
      expect(await screen.findByText('Мест занято: 4 из 10')).toBeInTheDocument();
      expect(screen.getByLabelText('Ник')).toHaveValue('');
      expect(screen.getByLabelText('Ник')).toBeDisabled();
      expect(screen.getByRole('button', { name: /Создать ссылку/ })).toBeDisabled();
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Пока она действует, новую создать нельзя',
      );
    });

    it.each(['admin', 'Admin'])(
      'Должен не давать создать ссылку на ник %s ещё на фронте',
      async (nick) => {
        const { user } = await renderUsersPage();

        await user.type(screen.getByLabelText('Ник'), nick);
        await user.type(screen.getByLabelText('Описание'), 'Попытка');
        await user.click(screen.getByRole('button', { name: /Создать ссылку/ }));

        expect(await screen.findByText('Этот ник зарезервирован')).toBeInTheDocument();
        expect(usersApi.createInvite).not.toHaveBeenCalled();
      },
    );

    it('Должен требовать описание и латинский ник', async () => {
      const { user } = await renderUsersPage();

      await user.type(screen.getByLabelText('Ник'), 'мария');
      await user.click(screen.getByRole('button', { name: /Создать ссылку/ }));

      expect(
        await screen.findByText('Только латинские буквы, цифры, точка, дефис и подчёркивание'),
      ).toBeInTheDocument();
      expect(screen.getByText('Введите описание')).toBeInTheDocument();
      expect(usersApi.createInvite).not.toHaveBeenCalled();
    });

    it('Должен выключать форму, когда занято 10 мест из 10', async () => {
      vi.mocked(usersApi.getUsers).mockResolvedValue({
        items: [admin, ...Array.from({ length: 8 }, (_, index) => user(`user${index}`))],
      });
      vi.mocked(usersApi.getInvites).mockResolvedValue({ items: [invite('pending')] });
      await renderUsersPage();

      expect(await screen.findByText('Мест занято: 10 из 10')).toBeInTheDocument();
      expect(
        screen.getByText('Достигнут лимит: 10 пользователей, включая администратора'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Создать ссылку/ })).toBeDisabled();
      expect(screen.getByLabelText('Ник')).toBeDisabled();
    });

    it('Должен выключать форму, пока действует ссылка, и включать после её отзыва', async () => {
      vi.mocked(usersApi.getInvites).mockResolvedValue({ items: [invite('petr')] });
      const { user } = await renderUsersPage();

      expect(await screen.findByText('Описание petr')).toBeInTheDocument();
      expect(screen.getByLabelText('Ссылка для petr действует ещё')).toHaveTextContent(/[45]:\d\d/);
      expect(screen.getByText('Уже действует ссылка для petr')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Создать ссылку/ })).toBeDisabled();

      vi.mocked(usersApi.getInvites).mockResolvedValue({ items: [] });
      await user.click(screen.getByRole('button', { name: 'Отозвать' }));
      await user.click(await confirmButton('Отозвать'));

      expect(usersApi.revokeInvite).toHaveBeenCalledWith('petr');
      await waitFor(() => expect(screen.queryByText('Описание petr')).not.toBeInTheDocument());
      expect(screen.queryByText('Уже действует ссылка для petr')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Создать ссылку/ })).toBeEnabled();
    });
  });
});
