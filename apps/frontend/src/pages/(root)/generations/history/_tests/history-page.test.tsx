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
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as generationsApi from '../../_api';

vi.mock('../../_api', () => ({
  getGenerationJobs: vi.fn(),
  stopGenerationJob: vi.fn(),
  deleteGenerationJob: vi.fn(),
  deleteGenerationResult: vi.fn(),
  rerunGenerationTask: vi.fn(),
  getFileBlob: vi.fn(),
  watchGenerationJob: vi.fn(),
}));

// своя сверка шкалы в шапке не отвечает: её число приходит из ответов на удаление
vi.mock('~/stores/storageUsageApi', () => ({
  getStorageUsage: vi.fn(() => new Promise(() => {})),
}));

const SET_ID = '0b9d6a3e-6f3c-4a59-9a8f-000000000001';
const JOB_ID = '0b9d6a3e-6f3c-4a59-9a8f-0000000000aa';
const RERUN_ID = '0b9d6a3e-6f3c-4a59-9a8f-0000000000cc';

const summary = (overrides: Partial<GenerationJobSummaryType> = {}): GenerationJobSummaryType => ({
  id: JOB_ID,
  workflow: 'gpt-covers',
  status: 'completed',
  ownerLogin: 'maria',
  queuePosition: null,
  results: {
    setId: SET_ID,
    setName: 'Осень',
    runId: JOB_ID,
    folder: 'gpt-covers_2026-11-01_14-05-07',
  },
  createdAt: '2026-11-01T14:05:00.000Z',
  startedAt: '2026-11-01T14:05:07.000Z',
  finishedAt: '2026-11-01T14:08:12.000Z',
  error: null,
  counts: { total: 3, pending: 0, active: 0, done: 2, failed: 1, skipped: 0 },
  prompt: 'Перекрась водолазку',
  width: null,
  rerunOf: null,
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
  result: { name, fileId: status === 'done' ? `result-${name}` : null, deleted: false },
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
    vi.mocked(generationsApi.deleteGenerationResult).mockReset();
    vi.mocked(generationsApi.rerunGenerationTask).mockReset();
    useStorageUsageStore.setState({ usage: null });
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

    it('Должен быть отдельным пунктом бургер-меню', async () => {
      const user = userEvent.setup();
      const router = renderApp('/');

      await user.click(await screen.findByRole('button', { name: 'Открыть меню' }));
      await user.click(
        within(screen.getByRole('complementary')).getByRole('menuitem', {
          // у отдельного пункта есть иконка — её подпись тоже в имени
          name: /История генераций/,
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

    it('Должен перезапускать задачу с новым промптом и открывать перезапуск', async () => {
      const rerun = job({
        id: RERUN_ID,
        status: 'queued',
        queuePosition: 1,
        prompt: 'Перекрась водолазку в синий',
        rerunOf: { jobId: JOB_ID, itemIndex: 0 },
        counts: { total: 1, pending: 1, active: 0, done: 0, failed: 0, skipped: 0 },
        items: [
          item('a.png', 'pending', { result: { name: 'a_2.png', fileId: null, deleted: false } }),
        ],
      });
      vi.mocked(generationsApi.rerunGenerationTask).mockResolvedValue(rerun);
      const source = job();
      vi.mocked(generationsApi.watchGenerationJob).mockImplementation((id, signal) =>
        streamOf({ type: 'snapshot', job: id === RERUN_ID ? rerun : source })(id, signal),
      );
      const router = renderApp(`/generations/history/${JOB_ID}`);
      await screen.findByRole('region', { name: 'Вход и результат' }, PAGE_LOAD);
      const user = userEvent.setup();

      await user.click(viewer().getByRole('button', { name: /Перезапустить с новым промптом/ }));
      const prompt = await screen.findByLabelText('Промпт', { selector: '#rerun-task_prompt' });
      // начинается с прежнего промпта — меняется только он
      expect(prompt).toHaveValue('Перекрась водолазку');
      await user.clear(prompt);
      await user.type(prompt, 'Перекрась водолазку в синий');
      await user.click(screen.getByRole('button', { name: 'Перезапустить' }));

      expect(generationsApi.rerunGenerationTask).toHaveBeenCalledWith(JOB_ID, 0, {
        prompt: 'Перекрась водолазку в синий',
      });
      await waitFor(() =>
        expect(router.state.location.pathname).toBe(`/generations/history/${RERUN_ID}`),
      );
      // страница перезапуска: ссылка на исходную генерацию
      expect(
        await screen.findByRole('link', { name: 'исходной генерации' }, PAGE_LOAD),
      ).toHaveAttribute('href', `/generations/history/${JOB_ID}`);
    });

    it('Должен у перезапуска брать результат из папки исходной генерации', async () => {
      await openJob(
        job({
          id: RERUN_ID,
          rerunOf: { jobId: JOB_ID, itemIndex: 1 },
          results: {
            setId: SET_ID,
            setName: 'Осень',
            runId: JOB_ID,
            folder: 'gpt-covers_2026-11-01_14-05-07',
          },
          counts: { total: 1, pending: 0, active: 0, done: 1, failed: 0, skipped: 0 },
          items: [
            item('b.png', 'done', {
              result: { name: 'b_2.png', fileId: 'rerun-file', deleted: false },
            }),
          ],
        }),
      );

      expect(await result().findByRole('img', { name: 'b_2.png' })).toBeInTheDocument();
      expect(generationsApi.getFileBlob).toHaveBeenCalledWith(
        `photo-sets/${SET_ID}/runs/${JOB_ID}/files/rerun-file`,
        expect.any(AbortSignal),
        { skipErrorToast: true },
      );
      expect(screen.getByText(/Перезапуск задачи 2/)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: '«Осень» → results/gpt-covers_2026-11-01_14-05-07' }),
      ).toHaveAttribute('href', `/gallery?set=${SET_ID}&run=${JOB_ID}`);
    });

    it('Должен прятать перезапуск у чужой генерации', async () => {
      await openJob(job({ canManage: false }));

      expect(await inputs().findByRole('img', { name: 'a.png' })).toBeInTheDocument();
      expect(
        viewer().queryByRole('button', { name: /Перезапустить с новым промптом/ }),
      ).not.toBeInTheDocument();
    });

    it('Должен прятать перезапуск у апскейла — у него нет промпта', async () => {
      await openJob(job({ workflow: 'seedvr2-upscale', prompt: null, width: 3000 }));

      expect(await inputs().findByRole('img', { name: 'a.png' })).toBeInTheDocument();
      expect(
        viewer().queryByRole('button', { name: /Перезапустить с новым промптом/ }),
      ).not.toBeInTheDocument();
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

      await user.click(screen.getByRole('button', { name: /Удалить генерацию/ }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Удалить генерацию?' }));
      expect(
        dialog.getByText(/результаты \(2\) в папке results\/ набора «Осень»/),
      ).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Удалить' }));

      expect(generationsApi.deleteGenerationJob).toHaveBeenCalledWith(JOB_ID);
      await waitFor(() => expect(router.state.location.pathname).toBe('/generations/history'));
    });

    it('Должен удалять результат задачи после подтверждения — задача остаётся в истории', async () => {
      vi.mocked(generationsApi.deleteGenerationResult).mockResolvedValue({
        run: {
          id: JOB_ID,
          folder: 'gpt-covers_2026-11-01_14-05-07',
          workflow: 'gpt-covers',
          ownerLogin: 'maria',
          canDelete: true,
          filesCount: 1,
          totalBytes: 1024,
          createdAt: '2026-11-01T14:05:07.000Z',
        },
        set: {
          id: SET_ID,
          name: 'Осень',
          section: 'product',
          categoryId: '1f3a2685-4c07-4c1f-919f-84c3e03ac2e6',
          wbFolder: null,
          path: ['Исходные фото товара', 'Джинсы', 'Осень'],
          ownerLogin: 'maria',
          canManage: true,
          photosCount: 3,
          totalBytes: 3072,
          runsCount: 1,
          createdAt: '2026-10-30T10:00:00.000Z',
        },
        usage: { usedBytes: 512 * 1024 ** 2, limitBytes: 10 * 1024 ** 3 },
      });
      const { user } = await openJob();

      expect(await result().findByRole('img', { name: 'a.png' })).toBeInTheDocument();
      await user.click(result().getByRole('button', { name: /Удалить фото/ }));
      expect(await screen.findByText('Удалить «a.png»?')).toBeInTheDocument();
      await user.click((await screen.findAllByRole('button', { name: 'Удалить' })).at(-1)!);

      expect(generationsApi.deleteGenerationResult).toHaveBeenCalledWith(JOB_ID, 'result-a.png');
      // задача на месте, вместо картинки — пометка, кнопки больше нет
      expect(await result().findByText('Результат «a.png» удалён')).toBeInTheDocument();
      // и то же всплывающим сообщением
      expect(screen.getAllByText('Результат «a.png» удалён')).toHaveLength(2);
      expect(result().queryByRole('img')).not.toBeInTheDocument();
      expect(result().queryByRole('button', { name: /Удалить фото/ })).not.toBeInTheDocument();
      expect(viewer().getByText('1 из 3')).toBeInTheDocument();
      expect(viewer().getByRole('cell', { name: 'a.png — удалён' })).toBeInTheDocument();
      // шкала в шапке видит освободившееся место сразу
      expect(
        screen.getByRole('link', { name: 'Место в хранилище: занято 512 МБ из 10 ГБ' }),
      ).toBeInTheDocument();
    });

    it('Должен показывать удалённый результат без запроса файла', async () => {
      await openJob(
        job({
          items: [
            item('a.png', 'done', { result: { name: 'a.png', fileId: null, deleted: true } }),
          ],
        }),
      );

      expect(result().getByText('Результат «a.png» удалён')).toBeInTheDocument();
      expect(generationsApi.getFileBlob).not.toHaveBeenCalledWith(
        expect.stringContaining('/runs/'),
        expect.anything(),
        expect.anything(),
      );
    });

    it('Должен не давать управлять чужой генерацией', async () => {
      await openJob(job({ canManage: false }));

      // ни генерацию, ни её результаты по одному
      expect(await result().findByRole('img', { name: 'a.png' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Удалить/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Остановить/ })).not.toBeInTheDocument();
    });

    it('Должен останавливать свою идущую генерацию', async () => {
      vi.mocked(generationsApi.stopGenerationJob).mockResolvedValue(job({ status: 'stopping' }));
      const { user } = await openJob(job({ status: 'running', finishedAt: null }));

      // идущую генерацию целиком не удалить, а готовые результаты по одному — можно
      expect(screen.queryByRole('button', { name: /Удалить генерацию/ })).not.toBeInTheDocument();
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
