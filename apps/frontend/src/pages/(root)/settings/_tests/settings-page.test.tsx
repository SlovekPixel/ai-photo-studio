import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { IntegrationType } from 'types/settings';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '~/pages/(auth)/_store';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as settingsApi from '../_api';

vi.mock('../_api', () => ({
  getIntegrations: vi.fn(),
  getS3Settings: vi.fn(),
  saveS3Settings: vi.fn(),
  changeAdminPassword: vi.fn(),
  saveIntegrationKey: vi.fn(),
  deleteIntegrationKey: vi.fn(),
}));

vi.mock('~/stores/storageUsageApi', () => ({
  getStorageUsage: vi.fn(() => new Promise(() => {})),
}));

vi.mock('~/stores/diskUploadsApi', () => ({
  getYandexDiskStatus: vi.fn(),
  startDiskUpload: vi.fn(),
  getDiskUploads: vi.fn(async () => ({ items: [] })),
}));

const COMFY_KEY = 'comfyui-secret-key-123';

const integration = (overrides: Partial<IntegrationType> = {}): IntegrationType => ({
  name: 'comfyui',
  configured: false,
  updatedAt: null,
  updatedBy: null,
  ...overrides,
});

const NOTHING_SET = {
  items: [integration(), integration({ name: 'yandex-disk' })],
};

/** Карточка сервиса: статус, поле ключа и кнопки. */
const card = (title: 'ComfyUI' | 'Яндекс Диск') =>
  within(screen.getByRole('region', { name: title }));

const renderSettings = async () => {
  const router = renderApp('/settings');
  await screen.findByRole('heading', { name: 'Настройки' }, { timeout: 5_000 });
  await screen.findByRole('region', { name: 'ComfyUI' });

  return { router, user: userEvent.setup() };
};

describe('Настройки', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(settingsApi.getS3Settings).mockReset().mockResolvedValue({
      configured: false,
      endpoint: 'https://s3.example.com',
      region: 'eu-west-1',
      bucket: '',
    });
    vi.mocked(settingsApi.saveS3Settings).mockReset();
    vi.mocked(settingsApi.changeAdminPassword).mockReset();
    vi.mocked(settingsApi.getIntegrations).mockReset().mockResolvedValue(NOTHING_SET);
    vi.mocked(settingsApi.saveIntegrationKey).mockReset();
    vi.mocked(settingsApi.deleteIntegrationKey).mockReset();
    useAuthStore.getState().setSession(createSession());
  });

  it('Проверяет подтверждение нового пароля и завершает сессию после смены', async () => {
    vi.mocked(settingsApi.changeAdminPassword).mockResolvedValue(undefined);
    const { user } = await renderSettings();
    const password = within(screen.getByRole('region', { name: 'Пароль администратора' }));
    await user.type(password.getByLabelText('Текущий пароль'), 'old-password');
    await user.type(password.getByLabelText('Новый пароль', { exact: true }), 'BrandNewPassword1');
    await user.type(password.getByLabelText('Повторите новый пароль'), 'DifferentPassword2');
    await user.click(password.getByRole('button', { name: 'Сменить пароль' }));
    expect(await password.findByText('Пароли не совпадают')).toBeInTheDocument();
    expect(settingsApi.changeAdminPassword).not.toHaveBeenCalled();
    await user.clear(password.getByLabelText('Повторите новый пароль'));
    await user.type(password.getByLabelText('Повторите новый пароль'), 'BrandNewPassword1');
    await user.click(password.getByRole('button', { name: 'Сменить пароль' }));
    await waitFor(() => expect(useAuthStore.getState().status).toBe('anonymous'));
    expect(settingsApi.changeAdminPassword).toHaveBeenCalledWith({
      currentPassword: 'old-password',
      newPassword: 'BrandNewPassword1',
      confirmPassword: 'BrandNewPassword1',
    });
  });

  it('Подключает S3 из настроек и очищает поля ключей', async () => {
    const remote = {
      endpoint: 'https://objects.example.com',
      region: 'eu-west-1',
      bucket: 'photos',
    };
    vi.mocked(settingsApi.saveS3Settings).mockResolvedValue({ ...remote, configured: true });
    const { user } = await renderSettings();
    const storage = within(screen.getByRole('region', { name: 'Хранилище S3' }));
    const endpoint = await storage.findByLabelText('URL S3 API');
    await user.clear(endpoint);
    await user.type(endpoint, remote.endpoint);
    await user.type(storage.getByLabelText('Имя бакета'), remote.bucket);
    await user.type(storage.getByLabelText('Access Key ID'), 'access-id');
    await user.type(storage.getByLabelText('Secret Access Key'), 'super-secret');
    await user.click(storage.getByRole('button', { name: 'Проверить и сохранить' }));
    expect(await storage.findByText('Хранилище S3 подключено')).toBeInTheDocument();
    expect(settingsApi.saveS3Settings).toHaveBeenCalledWith({
      ...remote,
      accessKeyId: 'access-id',
      secretAccessKey: 'super-secret',
    });
    await user.click(storage.getByRole('button', { name: 'Отредактировать' }));
    expect(storage.getByLabelText('URL S3 API')).toHaveValue(remote.endpoint);
    expect(storage.getByLabelText('Secret Access Key')).toHaveValue('');
    expect(storage.getByLabelText('Access Key ID')).toHaveValue('');
  });

  it('Должен быть пунктом бургер-меню администратора', async () => {
    const { user } = await renderSettings();

    await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
    const sideMenu = within(screen.getByRole('complementary'));
    expect(sideMenu.getByRole('menuitem', { name: /Настройки/ })).toBeInTheDocument();
  });

  it('Должен не пускать обычного пользователя', async () => {
    useAuthStore.getState().setSession(createSession({ login: 'maria', isAdmin: false }));
    const router = renderApp('/settings');

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(settingsApi.getIntegrations).not.toHaveBeenCalled();
  });

  it('Должен показывать, задан ли ключ, и подсказывать у знака вопроса, где его взять', async () => {
    vi.mocked(settingsApi.getIntegrations).mockResolvedValue({
      items: [
        integration({
          configured: true,
          updatedAt: '2026-11-19T10:00:00.000Z',
          updatedBy: 'admin',
        }),
        integration({ name: 'yandex-disk' }),
      ],
    });
    const { user } = await renderSettings();

    expect(card('ComfyUI').getByText('Ключ ComfyUI задан')).toBeInTheDocument();
    expect(
      card('ComfyUI').getByText(/^Задан \d{2}\.11\.2026 \d{2}:\d{2}, admin$/),
    ).toBeInTheDocument();
    expect(card('Яндекс Диск').getByText('Токен Яндекс Диска не задан')).toBeInTheDocument();
    expect(card('Яндекс Диск').getByLabelText('Токен Яндекс Диска')).toHaveValue('');
    expect(card('ComfyUI').queryByLabelText('Ключ ComfyUI')).not.toBeInTheDocument();

    await user.hover(card('Яндекс Диск').getByRole('img', { name: 'question-circle' }));
    expect(await screen.findByRole('link', { name: 'Создать приложение' })).toHaveAttribute(
      'href',
      'https://oauth.yandex.ru/client/new/',
    );
    expect(screen.getByText(/«Запись в любом месте на Диске»/)).toBeInTheDocument();

    await user.click(card('ComfyUI').getByRole('button', { name: 'Отредактировать' }));
    expect(card('ComfyUI').getByLabelText('Ключ ComfyUI')).toHaveValue('');
    await user.hover(card('ComfyUI').getByRole('img', { name: 'question-circle' }));
    expect(await screen.findByText(/platform\.comfy\.org\/profile\/api-keys/)).toBeInTheDocument();

    await user.type(card('ComfyUI').getByLabelText('Ключ ComfyUI'), 'draft-key');
    await user.click(card('ComfyUI').getByRole('button', { name: 'Отмена' }));
    expect(card('ComfyUI').queryByLabelText('Ключ ComfyUI')).not.toBeInTheDocument();
    await user.click(card('ComfyUI').getByRole('button', { name: 'Отредактировать' }));
    expect(card('ComfyUI').getByLabelText('Ключ ComfyUI')).toHaveValue('');
    expect(settingsApi.saveIntegrationKey).not.toHaveBeenCalled();
  });

  it('Должен сохранять ключ и сразу показывать, что он задан, не показывая сам ключ', async () => {
    vi.mocked(settingsApi.saveIntegrationKey).mockResolvedValue(
      integration({ configured: true, updatedAt: '2026-11-19T10:00:00.000Z', updatedBy: 'admin' }),
    );
    const { user } = await renderSettings();

    const field = card('ComfyUI').getByLabelText('Ключ ComfyUI');
    await user.type(field, `  ${COMFY_KEY} `);
    await user.click(card('ComfyUI').getByRole('button', { name: 'Сохранить' }));

    expect(settingsApi.saveIntegrationKey).toHaveBeenCalledWith('comfyui', COMFY_KEY);
    expect(await card('ComfyUI').findByText('Ключ ComfyUI задан')).toBeInTheDocument();
    expect(card('ComfyUI').queryByLabelText('Ключ ComfyUI')).not.toBeInTheDocument();
    expect(card('ComfyUI').getByRole('button', { name: 'Отредактировать' })).toBeInTheDocument();
    expect(screen.getByText('Ключ ComfyUI: сохранён')).toBeInTheDocument();
  });

  it('Должен оставлять введённое, если сервис ключ не принял', async () => {
    vi.mocked(settingsApi.saveIntegrationKey).mockRejectedValue(new Error('400'));
    const { user } = await renderSettings();

    const field = card('Яндекс Диск').getByLabelText('Токен Яндекс Диска');
    await user.type(field, 'wrong-token');
    await user.click(card('Яндекс Диск').getByRole('button', { name: 'Сохранить' }));

    await waitFor(() => expect(settingsApi.saveIntegrationKey).toHaveBeenCalled());
    expect(field).toHaveValue('wrong-token');
    expect(card('Яндекс Диск').getByText('Токен Яндекс Диска не задан')).toBeInTheDocument();
  });

  it('Должен проверять ключ до отправки теми же текстами, что бэкенд', async () => {
    const { user } = await renderSettings();

    await user.click(card('ComfyUI').getByRole('button', { name: 'Сохранить' }));
    expect(await card('ComfyUI').findByText('Введите ключ')).toBeInTheDocument();

    await user.type(card('ComfyUI').getByLabelText('Ключ ComfyUI'), 'ключ с пробелом');
    await user.click(card('ComfyUI').getByRole('button', { name: 'Сохранить' }));
    expect(
      await card('ComfyUI').findByText('Ключ — латиница, цифры и знаки, без пробелов'),
    ).toBeInTheDocument();
    expect(settingsApi.saveIntegrationKey).not.toHaveBeenCalled();
  });

  it('Должен удалять ключ после подтверждения', async () => {
    vi.mocked(settingsApi.getIntegrations).mockResolvedValue({
      items: [
        integration(),
        integration({
          name: 'yandex-disk',
          configured: true,
          updatedAt: '2026-11-19T10:00:00.000Z',
          updatedBy: 'admin',
        }),
      ],
    });
    vi.mocked(settingsApi.deleteIntegrationKey).mockResolvedValue(
      integration({
        name: 'yandex-disk',
        updatedAt: '2026-11-19T11:00:00.000Z',
        updatedBy: 'admin',
      }),
    );
    const { user } = await renderSettings();

    // у незаданного ключа удалять нечего
    expect(card('ComfyUI').queryByRole('button', { name: 'Удалить' })).not.toBeInTheDocument();
    await user.click(card('Яндекс Диск').getByRole('button', { name: 'Удалить' }));
    expect(
      await screen.findByText('Выгрузка на Яндекс Диск станет недоступна всем'),
    ).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Удалить' }).at(-1)!);

    expect(settingsApi.deleteIntegrationKey).toHaveBeenCalledWith('yandex-disk');
    expect(await card('Яндекс Диск').findByText('Токен Яндекс Диска не задан')).toBeInTheDocument();
    expect(card('Яндекс Диск').getByLabelText('Токен Яндекс Диска')).toHaveValue('');
    expect(card('Яндекс Диск').getByText(/^Удалён /)).toBeInTheDocument();
  });
});
