import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  GenerationItemType,
  GenerationJobEventType,
  GenerationJobSummaryType,
  GenerationJobType,
} from 'types/generations';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventStreamError } from '~/eventStream';
import { useAuthStore } from '~/pages/(auth)/_store';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as generationsApi from '../../_api';

vi.mock('../../_api', () => ({
  getGenerationJobs: vi.fn(),
  stopGenerationJob: vi.fn(),
  deleteGenerationJob: vi.fn(),
  getFileBlob: vi.fn(),
  watchGenerationJob: vi.fn(),
}));

const SET_ID = '0b9d6a3e-6f3c-4a59-9a8f-000000000001';
const JOB_ID = '0b9d6a3e-6f3c-4a59-9a8f-0000000000aa';

const summary = (overrides: Partial<GenerationJobSummaryType> = {}): GenerationJobSummaryType => ({
  id: JOB_ID,
  workflow: 'gpt-covers',
  status: 'completed',
  ownerLogin: 'maria',
  queuePosition: null,
  results: { setId: SET_ID, setName: 'Осень', folder: 'gpt-covers_2026-11-01_14-05-07' },
  createdAt: '2026-11-01T14:05:00.000Z',
  startedAt: '2026-11-01T14:05:07.000Z',
  finishedAt: '2026-11-01T14:08:12.000Z',
  error: null,
  counts: { total: 3, pending: 0, active: 0, done: 2, failed: 1, skipped: 0 },
  prompt: 'Перекрась водолазку',
  width: null,
  canManage: true,
  ...overrides,
});

/** Задача обложек: базовое изображение + фото набора → результат под именем фото. */
const item = (
  name: string,
  status: GenerationItemType['status'],
  extra: Partial<GenerationItemType> = {},
): GenerationItemType => ({
  label: name,
  status,
  error: null,
  prompt: null,
  sources: [
    { kind: 'input', field: 'baseImage' },
    { kind: 'photo', setId: SET_ID, setName: 'Осень', photoId: `photo-${name}`, name },
  ],
  result: { name, fileId: status === 'done' ? `result-${name}` : null },
  ...extra,
});

const job = (overrides: Partial<GenerationJobType> = {}): GenerationJobType => ({
  ...summary(),
  inputs: [{ field: 'baseImage', name: 'водолазка.png', size: 1024 }],
  items: [
    item('a.png', 'done'),
    item('b.png', 'failed', { error: { message: 'Узел GPT вернул ошибку' } }),
    item('c.png', 'done'),
  ],
  ...overrides,
});

/** Поток событий: отдаёт события и висит, пока страница не закроет его. */
const streamOf = (...events: GenerationJobEventType[]) =>
  async function* (_id: string, signal: AbortSignal) {
    for (const event of events) yield event;
    await new Promise((resolve) => signal.addEventListener('abort', resolve));
  };

const openJob = async (value: GenerationJobType = job()) => {
  vi.mocked(generationsApi.watchGenerationJob).mockImplementation(
    streamOf({ type: 'snapshot', job: value }),
  );
  const router = renderApp(`/generations/history/${value.id}`);
  await screen.findByRole('region', { name: 'Вход и результат' }, PAGE_LOAD);

  return { router, user: userEvent.setup() };
};

/** Первый показ страницы ждёт ленивый чанк роута: при параллельном прогоне это дольше секунды. */
const PAGE_LOAD = { timeout: 5_000 };

const viewer = () => within(screen.getByRole('region', { name: 'Вход и результат' }));
const inputs = () => within(viewer().getByRole('group', { name: 'Вход' }));
const result = () => within(viewer().getByRole('group', { name: 'Результат' }));

describe('История генераций', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeAll(() => {
    // в jsdom нет object URL — подставляем свои, по пути файла
    URL.createObjectURL = vi.fn((blob: Blob) => `blob:${(blob as File).name}`);
    URL.revokeObjectURL = vi.fn();
  });

  afterAll(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  beforeEach(() => {
    vi.mocked(generationsApi.getGenerationJobs)
      .mockReset()
      .mockResolvedValue({ items: [summary()], total: 1, page: 1, pageSize: 20 });
    vi.mocked(generationsApi.stopGenerationJob).mockReset();
    vi.mocked(generationsApi.deleteGenerationJob).mockReset().mockResolvedValue(undefined);
    vi.mocked(generationsApi.getFileBlob)
      .mockReset()
      .mockImplementation(async (path) => new File(['png'], path, { type: 'image/png' }));
    vi.mocked(generationsApi.watchGenerationJob).mockReset();
    useAuthStore.getState().setSession(createSession());
  });

  describe('Список', () => {
    it('Должен показывать генерации всех: кто, сколько задач и сколько удалось', async () => {
      renderApp('/generations/history');

      const row = (await screen.findByRole('cell', { name: 'maria' }, PAGE_LOAD)).closest('tr')!;
      expect(within(row).getByText('Обложки (GPT)')).toBeInTheDocument();
      expect(within(row).getByText('Осень')).toBeInTheDocument();
      expect(within(row).getByText('3')).toBeInTheDocument();
      expect(within(row).getByText('2')).toBeInTheDocument();
      expect(within(row).getByText('Готово')).toBeInTheDocument();
      expect(within(row).getByText('3 мин 05 с')).toBeInTheDocument();
      expect(generationsApi.getGenerationJobs).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
    });

    it('Должен показывать только свои по переключателю', async () => {
      const user = userEvent.setup();
      renderApp('/generations/history');
      await screen.findByRole('cell', { name: 'maria' }, PAGE_LOAD);

      await user.click(screen.getByRole('switch', { name: 'Только мои' }));

      await waitFor(() =>
        expect(generationsApi.getGenerationJobs).toHaveBeenLastCalledWith({
          page: 1,
          pageSize: 20,
          mine: true,
        }),
      );
    });

    it('Должен открывать генерацию по клику на строку', async () => {
      vi.mocked(generationsApi.watchGenerationJob).mockImplementation(
        streamOf({ type: 'snapshot', job: job() }),
      );
      const user = userEvent.setup();
      const router = renderApp('/generations/history');

      await user.click(await screen.findByRole('cell', { name: 'maria' }, PAGE_LOAD));

      expect(await screen.findByRole('region', { name: 'Вход и результат' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(`/generations/history/${JOB_ID}`);
    });

    it('Должен быть в бургер-меню в группе генерации', async () => {
      const user = userEvent.setup();
      const router = renderApp('/');

      await user.click(await screen.findByRole('button', { name: 'Открыть меню' }));
      await user.click(
        within(screen.getByRole('complementary')).getByRole('menuitem', {
          name: 'История генераций',
        }),
      );

      expect(await screen.findByRole('heading', { name: 'История генераций' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/generations/history');
    });
  });

  describe('Генерация', () => {
    it('Должен показывать итоги, общий промпт и изображение из формы', async () => {
      await openJob();

      expect(screen.getByRole('heading', { name: 'Обложки (GPT)' })).toBeInTheDocument();
      expect(screen.getByText('Кто запустил').closest('tr')).toHaveTextContent('maria');
      expect(screen.getAllByText('Перекрась водолазку').length).toBeGreaterThan(0);
      expect(screen.getByRole('link', { name: /«Осень» → results\/gpt-covers_/ })).toHaveAttribute(
        'href',
        `/gallery?set=${SET_ID}&run=${JOB_ID}`,
      );
      expect(
        await screen.findByRole('img', { name: 'Базовое изображение: водолазка.png' }),
      ).toBeInTheDocument();
    });

    it('Должен показывать вход задачи и её результат, листать стрелками и клавиатурой', async () => {
      const { user } = await openJob();

      // задача 1: базовое изображение + фото набора → результат
      expect(await inputs().findByRole('img', { name: 'a.png' })).toBeInTheDocument();
      expect(inputs().getByRole('img', { name: 'Базовое изображение' })).toBeInTheDocument();
      expect(await result().findByRole('img', { name: 'a.png' })).toBeInTheDocument();
      expect(viewer().getByText('1 из 3')).toBeInTheDocument();
      expect(generationsApi.getFileBlob).toHaveBeenCalledWith(
        `photo-sets/${SET_ID}/photos/photo-a.png`,
        expect.any(AbortSignal),
        { skipErrorToast: true },
      );
      expect(generationsApi.getFileBlob).toHaveBeenCalledWith(
        `generations/jobs/${JOB_ID}/inputs/baseImage`,
        expect.any(AbortSignal),
        { skipErrorToast: true },
      );
      expect(generationsApi.getFileBlob).toHaveBeenCalledWith(
        `photo-sets/${SET_ID}/runs/${JOB_ID}/files/result-a.png`,
        expect.any(AbortSignal),
        { skipErrorToast: true },
      );

      // задача 2 не получилась — вместо результата причина
      await user.click(viewer().getByRole('button', { name: 'Следующая задача' }));
      expect(await inputs().findByRole('img', { name: 'b.png' })).toBeInTheDocument();
      expect(result().getByRole('alert')).toHaveTextContent('Узел GPT вернул ошибку');

      await user.keyboard('{ArrowRight}');
      expect(await result().findByRole('img', { name: 'c.png' })).toBeInTheDocument();
      expect(viewer().getByText('3 из 3')).toBeInTheDocument();
      expect(viewer().getByRole('button', { name: 'Следующая задача' })).toBeDisabled();

      await user.keyboard('{ArrowLeft}{ArrowLeft}');
      expect(await result().findByRole('img', { name: 'a.png' })).toBeInTheDocument();
    });

    it('Должен искать задачу по имени файла и фильтровать по итогу', async () => {
      const { user } = await openJob();

      await user.type(viewer().getByRole('searchbox', { name: 'Поиск по имени файла' }), 'C.PNG');

      expect(await result().findByRole('img', { name: 'c.png' })).toBeInTheDocument();
      expect(viewer().getByText('1 из 1')).toBeInTheDocument();

      await user.clear(viewer().getByRole('searchbox', { name: 'Поиск по имени файла' }));
      await user.click(viewer().getByText('С ошибкой (1)'));

      expect(await inputs().findByRole('img', { name: 'b.png' })).toBeInTheDocument();
      expect(viewer().getByText('1 из 1')).toBeInTheDocument();
    });

    it('Должен показывать свой промпт у задач воронки', async () => {
      await openJob(
        job({
          workflow: 'nbp-funnel',
          prompt: null,
          inputs: [{ field: 'firstImage', name: 'лицо.png', size: 10 }],
          items: [
            {
              ...item('funnel_00001_.png', 'done'),
              label: 'Портрет у окна',
              prompt: 'Портрет у окна, мягкий свет',
              sources: [{ kind: 'input', field: 'firstImage' }],
            },
          ],
        }),
      );

      expect(viewer().getByText('Промпт этой задачи')).toBeInTheDocument();
      expect(viewer().getByText('Портрет у окна, мягкий свет')).toBeInTheDocument();
      expect(await inputs().findByRole('img', { name: 'Изображение 1' })).toBeInTheDocument();
      expect(inputs().getByText('лицо.png')).toBeInTheDocument();
    });

    it('Должен удалять закончившуюся генерацию после подтверждения', async () => {
      const { router, user } = await openJob();

      await user.click(screen.getByRole('button', { name: /Удалить/ }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Удалить генерацию?' }));
      expect(
        dialog.getByText(/результаты \(2\) в папке results\/ набора «Осень»/),
      ).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Удалить' }));

      expect(generationsApi.deleteGenerationJob).toHaveBeenCalledWith(JOB_ID);
      await waitFor(() => expect(router.state.location.pathname).toBe('/generations/history'));
    });

    it('Должен не давать управлять чужой генерацией', async () => {
      await openJob(job({ canManage: false }));

      expect(screen.queryByRole('button', { name: /Удалить/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Остановить/ })).not.toBeInTheDocument();
    });

    it('Должен останавливать свою идущую генерацию', async () => {
      vi.mocked(generationsApi.stopGenerationJob).mockResolvedValue(job({ status: 'stopping' }));
      const { user } = await openJob(job({ status: 'running', finishedAt: null }));

      expect(screen.queryByRole('button', { name: /Удалить/ })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Остановить/ }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Остановить' }),
      );

      expect(generationsApi.stopGenerationJob).toHaveBeenCalledWith(JOB_ID);
    });

    it('Должен говорить, что генерации нет', async () => {
      vi.mocked(generationsApi.watchGenerationJob).mockImplementation(
        // eslint-disable-next-line require-yield
        async function* () {
          throw new EventStreamError(404, 'Генерация не найдена');
        },
      );
      renderApp(`/generations/history/${JOB_ID}`);

      expect(await screen.findByText('Генерация не найдена')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'К истории генераций' })).toBeInTheDocument();
    });
  });
});
