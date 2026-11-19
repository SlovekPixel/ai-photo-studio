import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as diskApi from '~/stores/diskUploadsApi';
import { useDiskUploadsStore } from '~/stores/diskUploadsStore';
import { diskUpload } from '~/test-utils/diskUpload';
import { DiskUploadsTracker } from '../DiskUploadsTracker';

vi.mock('~/stores/diskUploadsApi', () => ({
  getYandexDiskStatus: vi.fn(),
  startDiskUpload: vi.fn(),
  getDiskUploads: vi.fn(),
}));

const FINISHED_AT = '2026-11-19T10:05:00.000Z';

const renderTracker = () =>
  render(
    <AntdApp>
      <DiskUploadsTracker />
    </AntdApp>,
  );

/** Следующая сверка с бэкендом — через интервал опроса. */
const nextPoll = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(2_000);
  });

const listOf = (...items: ReturnType<typeof diskUpload>[]) => ({ items });

describe('DiskUploadsTracker', () => {
  beforeEach(() => {
    // опрос — на setInterval; остальные таймеры настоящие, чтобы antd и findBy работали как обычно
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    vi.mocked(diskApi.getDiskUploads).mockReset().mockResolvedValue(listOf());
    useDiskUploadsStore.setState({ uploads: {}, hidden: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Должен подхватывать идущую выгрузку и показывать её ход до итога', async () => {
    vi.mocked(diskApi.getDiskUploads)
      .mockResolvedValueOnce(
        listOf(
          diskUpload({ status: 'running', total: 3, uploaded: 1 }),
          // закончилась до перезагрузки страницы — заново не всплывает
          diskUpload({ id: 'old', folder: 'Старая', status: 'done', finishedAt: FINISHED_AT }),
        ),
      )
      .mockResolvedValue(
        listOf(diskUpload({ status: 'done', total: 3, uploaded: 3, finishedAt: FINISHED_AT })),
      );
    renderTracker();

    expect(await screen.findByText('Выгружено 1 из 3')).toBeInTheDocument();
    expect(screen.getByText('Выгрузка на Яндекс Диск')).toBeInTheDocument();
    expect(screen.queryByText('ai_photo_studio/Старая')).not.toBeInTheDocument();

    await nextPoll();

    expect(await screen.findByText('Выгружено на Яндекс Диск: 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ai_photo_studio/Обложки осень' })).toHaveAttribute(
      'href',
      diskUpload().url,
    );
    // всё закончилось — опрос остановлен
    const polls = vi.mocked(diskApi.getDiskUploads).mock.calls.length;
    await nextPoll();
    expect(diskApi.getDiskUploads).toHaveBeenCalledTimes(polls);
  });

  it('Должен показывать, что не выгрузилось и почему', async () => {
    vi.mocked(diskApi.getDiskUploads).mockResolvedValue(
      listOf(
        diskUpload({
          status: 'done',
          total: 4,
          uploaded: 2,
          failed: 2,
          failures: [
            { name: '', message: 'Результаты удалили до выгрузки: 1 шт.' },
            { name: 'c.png', message: 'Файл больше, чем принимает Яндекс Диск' },
          ],
          finishedAt: FINISHED_AT,
        }),
      ),
    );
    useDiskUploadsStore.getState().track(diskUpload({ status: 'running', total: 4 }));
    renderTracker();

    expect(await screen.findByText('Выгружено 2 из 4')).toBeInTheDocument();
    expect(screen.getByText('Не выгружено: 2')).toBeInTheDocument();
    expect(screen.getByText('Результаты удалили до выгрузки: 1 шт.')).toBeInTheDocument();
    expect(screen.getByText('c.png — Файл больше, чем принимает Яндекс Диск')).toBeInTheDocument();
  });

  it('Должен объяснять, почему выгрузка прервана', async () => {
    vi.mocked(diskApi.getDiskUploads).mockResolvedValue(
      listOf(
        diskUpload({
          status: 'failed',
          total: 3,
          uploaded: 1,
          error: {
            message: 'На Яндекс Диске закончилось место',
            details: 'Освободите место на Диске или увеличьте его объём',
          },
          finishedAt: FINISHED_AT,
        }),
      ),
    );
    useDiskUploadsStore.getState().track(diskUpload({ status: 'running', total: 3 }));
    renderTracker();

    expect(await screen.findByText('На Яндекс Диске закончилось место')).toBeInTheDocument();
    expect(
      screen.getByText('Освободите место на Диске или увеличьте его объём'),
    ).toBeInTheDocument();
    expect(screen.getByText('Выгружено 1 из 3')).toBeInTheDocument();
    // что успело — уже в папке
    expect(screen.getByRole('link', { name: 'ai_photo_studio/Обложки осень' })).toBeInTheDocument();
  });

  it('Должен забывать выгрузки, когда пользователь вышел из приложения', async () => {
    vi.mocked(diskApi.getDiskUploads).mockResolvedValue(
      listOf(diskUpload({ status: 'running', total: 3, uploaded: 1 })),
    );
    const { unmount } = renderTracker();
    await screen.findByText('Выгружено 1 из 3');

    unmount();

    // следующий вошедший в этой вкладке не увидит чужую выгрузку и не упрётся в неё
    expect(useDiskUploadsStore.getState().uploads).toEqual({});
  });

  it('Должен прятать закрытый ход до итога', async () => {
    const user = userEvent.setup();
    vi.mocked(diskApi.getDiskUploads)
      .mockResolvedValueOnce(listOf(diskUpload({ status: 'running', total: 3, uploaded: 1 })))
      .mockResolvedValueOnce(listOf(diskUpload({ status: 'running', total: 3, uploaded: 2 })))
      .mockResolvedValue(
        listOf(diskUpload({ status: 'done', total: 3, uploaded: 3, finishedAt: FINISHED_AT })),
      );
    renderTracker();

    await screen.findByText('Выгружено 1 из 3');
    await user.click(screen.getByRole('button', { name: /close/i }));
    await waitFor(() =>
      expect(useDiskUploadsStore.getState().hidden).toEqual({ [diskUpload().id]: true }),
    );

    // ход дальше не показывается
    await nextPoll();
    expect(useDiskUploadsStore.getState().uploads[diskUpload().id]?.uploaded).toBe(2);
    expect(screen.queryByText('Выгружено 2 из 3')).not.toBeInTheDocument();

    await nextPoll();
    expect(await screen.findByText('Выгружено на Яндекс Диск: 3')).toBeInTheDocument();
  });
});
