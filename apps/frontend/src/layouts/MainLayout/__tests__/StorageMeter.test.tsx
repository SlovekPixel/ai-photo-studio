import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '~/pages/(auth)/_store';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import * as storageUsageApi from '~/stores/storageUsageApi';
import { createSession, renderApp } from '~/test-utils/renderApp';

vi.mock('~/stores/storageUsageApi', () => ({ getStorageUsage: vi.fn() }));

const GB = 1024 ** 3;
const usage = (usedGb: number) => ({ usedBytes: usedGb * GB, limitBytes: 40 * GB });

const findMeter = (name: string | RegExp) => screen.findByRole('link', { name });

describe('Шкала места в шапке', () => {
  beforeEach(() => {
    useStorageUsageStore.setState({ usage: null });
    vi.mocked(storageUsageApi.getStorageUsage).mockReset().mockResolvedValue(usage(12));
    useAuthStore.getState().setSession(createSession({ login: 'maria', isAdmin: false }));
  });

  it('Должен показывать, сколько места занято из лимита, и вести в галерею', async () => {
    renderApp('/');

    const meter = await findMeter('Место в хранилище: занято 12 ГБ из 40 ГБ');

    expect(meter).toHaveAttribute('href', '/gallery');
  });

  it.each([
    [34, 'Место заканчивается — удалите ненужные фото, наборы или генерации в галерее'],
    [39, 'Место почти закончилось: загрузки и результаты генераций скоро перестанут сохраняться'],
  ])('Должен предупреждать, когда занято %i ГБ из 40', async (usedGb, hint) => {
    vi.mocked(storageUsageApi.getStorageUsage).mockResolvedValue(usage(usedGb));

    renderApp('/');

    expect(
      await findMeter(new RegExp(`занято ${usedGb} ГБ из 40 ГБ\\. ${hint}`)),
    ).toBeInTheDocument();
  });

  it('Должен сверяться с бэкендом, когда пользователь возвращается на вкладку', async () => {
    renderApp('/');
    await findMeter(/занято 12 ГБ/);

    // пока вкладка была в фоне, генерация сохранила ещё результатов
    vi.mocked(storageUsageApi.getStorageUsage).mockResolvedValue(usage(13));
    fireEvent.focus(window);

    expect(await findMeter(/занято 13 ГБ/)).toBeInTheDocument();
  });

  it('Должен не показывать шкалу, пока бэкенд не ответил, и молчать о его сбое', async () => {
    vi.mocked(storageUsageApi.getStorageUsage).mockRejectedValue(new Error('503'));

    renderApp('/');
    await screen.findByRole('heading', { name: 'Главная' });
    await waitFor(() => expect(storageUsageApi.getStorageUsage).toHaveBeenCalled());

    expect(screen.queryByRole('link', { name: /Место в хранилище/ })).not.toBeInTheDocument();
  });
});
