import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '~/pages/(auth)/_store';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as inviteApi from '../_api';

vi.mock('../_api', () => ({ checkInvite: vi.fn(), register: vi.fn() }));

const PASSWORD = 'secret-password';

describe('Регистрация по ссылке', () => {
  beforeEach(() => {
    vi.mocked(inviteApi.checkInvite)
      .mockReset()
      .mockResolvedValue({
        login: 'maria',
        expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      });
    vi.mocked(inviteApi.register).mockReset().mockResolvedValue({ login: 'maria' });
    useAuthStore.getState().clearAuth();
  });

  it('Должен показывать ник из ссылки, создавать аккаунт и вести ко входу с этим ником', async () => {
    const router = renderApp('/invite/token-maria');
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Регистрация' })).toBeInTheDocument();
    expect(inviteApi.checkInvite).toHaveBeenCalledWith('token-maria');
    expect(screen.getByLabelText('Ник')).toHaveValue('maria');
    expect(screen.getByText(/Придумайте пароль/)).toHaveTextContent(
      /Ссылка действует ещё [45]:\d\d/,
    );

    await user.type(screen.getByLabelText('Пароль'), PASSWORD);
    await user.type(screen.getByLabelText('Повторите пароль'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Создать аккаунт' }));

    expect(inviteApi.register).toHaveBeenCalledWith({
      token: 'token-maria',
      password: PASSWORD,
      passwordConfirm: PASSWORD,
    });
    expect(await screen.findByText('Аккаунт создан — войдите с новым паролем')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.getByLabelText('Логин')).toHaveValue('maria');
  });

  it('Должен проверять длину пароля и совпадение повтора', async () => {
    renderApp('/invite/token-maria');
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Регистрация' });

    await user.type(screen.getByLabelText('Пароль'), '1234567');
    await user.type(screen.getByLabelText('Повторите пароль'), '12345678');
    await user.click(screen.getByRole('button', { name: 'Создать аккаунт' }));

    expect(await screen.findByText('Пароль — не короче 8 символов')).toBeInTheDocument();
    expect(screen.getByText('Пароли не совпадают')).toBeInTheDocument();
    expect(inviteApi.register).not.toHaveBeenCalled();
  });

  it('Должен сообщать о недействительной или устаревшей ссылке', async () => {
    vi.mocked(inviteApi.checkInvite).mockRejectedValue(new Error('404'));
    renderApp('/invite/expired-token');

    expect(await screen.findByText('Ссылка недействительна или устарела')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ко входу' })).toBeInTheDocument();
  });

  it('Должен открываться и с чужой активной сессией в браузере', async () => {
    useAuthStore.getState().setSession(createSession());
    const router = renderApp('/invite/token-maria');

    expect(await screen.findByRole('heading', { name: 'Регистрация' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/invite/token-maria');
  });
});
