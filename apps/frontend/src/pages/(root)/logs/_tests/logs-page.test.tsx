import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LogEntryType, LogsPageType } from 'types/logs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '~/pages/(auth)/_store';
import { createSession, renderApp } from '~/test-utils/renderApp';
import { getLogs } from '../_api';

vi.mock('../_api', () => ({ getLogs: vi.fn() }));

const log = (id: number, overrides: Partial<LogEntryType> = {}): LogEntryType => ({
  id,
  timestamp: '2026-10-25T12:00:00.000Z',
  level: 'warn',
  context: 'HTTP',
  message: 'POST /api/auth/login 401 3ms',
  method: 'POST',
  path: '/api/auth/login',
  statusCode: 401,
  ip: '10.0.0.7',
  comment: 'Неверный логин или пароль: Неудачная попытка 1 из 3',
  ...overrides,
});

const PAGE: LogsPageType = {
  items: [
    log(2, {
      context: 'Security',
      message: 'IP 10.0.0.9 заблокирован на 10 мин.',
      method: undefined,
      path: undefined,
      statusCode: undefined,
    }),
    log(1),
  ],
  total: 45,
  page: 1,
  pageSize: 20,
};

const lastQuery = () => vi.mocked(getLogs).mock.lastCall?.[0];

describe('Журналирование', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(getLogs).mockReset().mockResolvedValue(PAGE);
    useAuthStore.getState().clearAuth();
  });

  describe('Доступ', () => {
    it('Должен не показывать журнал в бургер-меню администратора', async () => {
      useAuthStore.getState().setSession(createSession());
      renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Открыть меню' }));
      // меню — в левой панели; antd ещё доигрывает анимацию popup-копии из свёрнутого состояния
      const sider = screen.getByRole('complementary');
      const sideMenu = within(sider);
      expect(sider).toHaveClass('ant-layout-sider-light');
      expect(sideMenu.getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual([
        'Галерея',
        'Генерация изображений',
        'Обложки (Nano Banana 2)',
        'Адаптив воронки (Nano Banana 2)',
        'Воронка (Nano Banana 2)',
        'Обложки (GPT)',
        'Адаптив воронки (GPT)',
        'Обложки (Seedream)',
        'Адаптив воронки (Seedream)',
        'Апскейл (SeedVR2)',
        'История генераций',
        'Оформление изображений',
        'Добавление логотипа',
        'Добавление SVG',
        'Пользователи',
        'Настройки',
      ]);
      expect(sideMenu.queryByText('Журналирование')).not.toBeInTheDocument();
    });

    it('Должен открывать журнал администратору по прямой ссылке', async () => {
      useAuthStore.getState().setSession(createSession());
      const router = renderApp('/logs');

      expect(await screen.findByRole('heading', { name: 'Журналирование' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/logs');
      expect(getLogs).toHaveBeenCalled();
    });

    it('Должен не показывать обычному пользователю админские разделы в меню', async () => {
      useAuthStore.getState().setSession(createSession({ login: 'editor', isAdmin: false }));
      renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Открыть меню' }));
      const sideMenu = within(screen.getByRole('complementary'));

      expect(sideMenu.getAllByRole('menuitem').map((item) => item.textContent?.trim())).toEqual([
        'Галерея',
        'Генерация изображений',
        'Обложки (Nano Banana 2)',
        'Адаптив воронки (Nano Banana 2)',
        'Воронка (Nano Banana 2)',
        'Обложки (GPT)',
        'Адаптив воронки (GPT)',
        'Обложки (Seedream)',
        'Адаптив воронки (Seedream)',
        'Апскейл (SeedVR2)',
        'История генераций',
        'Оформление изображений',
        'Добавление логотипа',
        'Добавление SVG',
      ]);
      expect(screen.queryByText('Журналирование')).not.toBeInTheDocument();
      expect(screen.queryByText('Пользователи')).not.toBeInTheDocument();
    });

    it('Должен возвращать обычного пользователя на главную при прямом заходе в журнал', async () => {
      useAuthStore.getState().setSession(createSession({ login: 'editor', isAdmin: false }));
      const router = renderApp('/logs');

      expect(await screen.findByRole('heading', { name: 'Главная' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/');
      expect(getLogs).not.toHaveBeenCalled();
    });
  });

  describe('Таблица', () => {
    beforeEach(() => {
      useAuthStore.getState().setSession(createSession());
    });

    it('Должен загружать первую страницу, новые записи первыми', async () => {
      renderApp('/logs');

      expect(await screen.findByText('IP 10.0.0.9 заблокирован на 10 мин.')).toBeInTheDocument();
      expect(screen.getByText('/api/auth/login')).toBeInTheDocument();
      expect(screen.getByText('Всего: 45')).toBeInTheDocument();
      expect(getLogs).toHaveBeenCalledWith({ page: 1, pageSize: 20, sort: 'desc' });
      // IP приходит с бэкенда, но в таблице его не показываем
      expect(screen.queryByRole('columnheader', { name: 'IP' })).not.toBeInTheDocument();
      expect(screen.queryByText('10.0.0.7')).not.toBeInTheDocument();
    });

    it('Должен искать по строке и начинать с первой страницы', async () => {
      renderApp('/logs');
      const user = userEvent.setup();
      await screen.findByText('Всего: 45');

      await user.click(screen.getByTitle('3'));
      await user.type(screen.getByRole('searchbox', { name: 'Поиск по журналу' }), 'неверный');

      await waitFor(() => expect(lastQuery()).toMatchObject({ search: 'неверный', page: 1 }));
    });

    it('Должен сортировать по дате в обе стороны', async () => {
      renderApp('/logs');
      const user = userEvent.setup();
      await screen.findByText('Всего: 45');

      const timeHeader = () => screen.getByRole('columnheader', { name: /Время/ });

      await user.click(timeHeader());
      await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'asc', page: 1 }));

      await user.click(timeHeader());
      await waitFor(() => expect(lastQuery()).toMatchObject({ sort: 'desc' }));
    });

    it('Должен листать страницы', async () => {
      renderApp('/logs');
      const user = userEvent.setup();
      await screen.findByText('Всего: 45');

      await user.click(screen.getByTitle('2'));

      await waitFor(() => expect(lastQuery()).toMatchObject({ page: 2, pageSize: 20 }));
    });

    it('Должен фильтровать по периоду «с» — «до»', async () => {
      renderApp('/logs');
      const user = userEvent.setup();
      await screen.findByText('Всего: 45');

      await user.click(screen.getByPlaceholderText('С'));
      await user.click(await screen.findByText('Последний час'));

      await waitFor(() => {
        const { from, to, page } = lastQuery() ?? {};

        expect(page).toBe(1);
        expect(Date.parse(to!) - Date.parse(from!)).toBeCloseTo(3_600_000, -4);
      });
    });
  });
});
