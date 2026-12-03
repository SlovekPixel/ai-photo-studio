import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clearCache } from 'ahooks';
import type {
  GenerationItemType,
  GenerationJobEventType,
  GenerationJobSummaryType,
  GenerationJobType,
} from 'types/generations';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventStreamError } from '~/eventStream';
import { YANDEX_DISK_STATUS_CACHE_KEY } from '~/hooks/useYandexDiskStatus';
import { useAuthStore } from '~/pages/(auth)/_store';
import * as diskApi from '~/stores/diskUploadsApi';
import { useDiskUploadsStore } from '~/stores/diskUploadsStore';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { diskUpload } from '~/test-utils/diskUpload';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as generationsApi from '../../_api';

vi.mock('../../_api', () => ({
  getGenerationJobs: vi.fn(),
  stopGenerationJob: vi.fn(),
  deleteGenerationJob: vi.fn(),
  deleteGenerationResult: vi.fn(),
  rerunGenerationTasks: vi.fn(),
  createRunArchiveTicket: vi.fn(),
  getFileBlob: vi.fn(),
  watchGenerationJob: vi.fn(),
}));

// своя сверка шкалы в шапке не отвечает: её число приходит из ответов на удаление
vi.mock('~/stores/storageUsageApi', () => ({
  getStorageUsage: vi.fn(() => new Promise(() => {})),
}));

vi.mock('~/stores/diskUploadsApi', () => ({
  getYandexDiskStatus: vi.fn(),
  startDiskUpload: vi.fn(),
  getDiskUploads: vi.fn(),
}));

const SET_ID = '0b9d6a3e-6f3c-4a59-9a8f-000000000001';
const JOB_ID = '0b9d6a3e-6f3c-4a59-9a8f-0000000000aa';
const RERUN_ID = '0b9d6a3e-6f3c-4a59-9a8f-0000000000cc';

const summary = (overrides: Partial<GenerationJobSummaryType> = {}): GenerationJobSummaryType => ({
  id: JOB_ID,
  name: 'тест гипотезы 1',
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
/** Строка задачи: её вход и результат. */
const task = (number: number) => within(viewer().getByRole('group', { name: `Задача ${number}` }));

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
    vi.mocked(generationsApi.rerunGenerationTasks).mockReset();
    vi.mocked(generationsApi.createRunArchiveTicket).mockReset();
    useStorageUsageStore.setState({ usage: null });
    vi.mocked(generationsApi.getFileBlob)
      .mockReset()
      .mockImplementation(async (path) => new File(['png'], path, { type: 'image/png' }));
    vi.mocked(generationsApi.watchGenerationJob).mockReset();
    clearCache(YANDEX_DISK_STATUS_CACHE_KEY);
    vi.mocked(diskApi.getYandexDiskStatus).mockReset().mockResolvedValue({ configured: true });
    vi.mocked(diskApi.startDiskUpload).mockReset();
    vi.mocked(diskApi.getDiskUploads).mockReset().mockResolvedValue({ items: [] });
    useDiskUploadsStore.setState({ uploads: {}, hidden: {} });
    useAuthStore.getState().setSession(createSession());
  });

  describe('Список', () => {
    it('Должен показывать генерации всех: название, кто, сколько задач и сколько удалось', async () => {
      renderApp('/generations/history');

      const row = (await screen.findByRole('cell', { name: 'maria' }, PAGE_LOAD)).closest('tr')!;
      // генерацию узнают по её названию
      expect(within(row).getByRole('link', { name: 'тест гипотезы 1' })).toHaveAttribute(
        'href',
        `/generations/history/${JOB_ID}`,
      );
      expect(within(row).getByText('Обложки (GPT)')).toBeInTheDocument();
      expect(within(row).getByText('Осень')).toBeInTheDocument();
      expect(within(row).getByText('3')).toBeInTheDocument();
      expect(within(row).getByText('2')).toBeInTheDocument();
      expect(within(row).getByText('Готово')).toBeInTheDocument();
      expect(within(row).getByText('3 мин 05 с')).toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: 'Ошибок' })).not.toBeInTheDocument();
      expect(generationsApi.getGenerationJobs).toHaveBeenCalledWith({
        page: 1,
        pageSize: 20,
        excludeWorkflow: 'seedvr2-upscale',
      });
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
          excludeWorkflow: 'seedvr2-upscale',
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
    it('Должен показывать название и сразу вход и результат — без таблицы итогов и промпта', async () => {
      await openJob();

      expect(screen.getByRole('heading', { name: 'тест гипотезы 1' })).toBeInTheDocument();
      expect(screen.queryByText('Кто запустил')).not.toBeInTheDocument();
      expect(screen.queryByText('Перекрась водолазку')).not.toBeInTheDocument();
      // базовое изображение у обложек общее — один раз сверху
      expect(await viewer().findAllByRole('img', { name: 'Базовое изображение' })).toHaveLength(1);
      expect(generationsApi.getFileBlob).toHaveBeenCalledWith(
        `generations/jobs/${JOB_ID}/inputs/baseImage`,
        expect.any(AbortSignal),
        { skipErrorToast: true },
      );
    });

    it('Должен листать фото, открытые из результатов генерации', async () => {
      const { user } = await openJob();
      await user.click(task(1).getByRole('button', { name: 'Открыть «Результат 1»' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'тест гипотезы 1' }));
      await user.click(dialog.getByRole('button', { name: 'Следующее фото' }));
      expect(await dialog.findByRole('img', { name: 'Результат: c.png' })).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Следующее фото' })).toBeDisabled();
    });

    it('Должен показывать все задачи сразу, строка за строкой: вход → результат, без имён файлов', async () => {
      await openJob();

      expect(await task(1).findByRole('img', { name: 'Вход 1' })).toBeInTheDocument();
      expect(await task(1).findByRole('img', { name: 'Результат 1' })).toBeInTheDocument();
      expect(await task(3).findByRole('img', { name: 'Результат 3' })).toBeInTheDocument();
      expect(generationsApi.getFileBlob).toHaveBeenCalledWith(
        `photo-sets/${SET_ID}/photos/photo-a.png`,
        expect.any(AbortSignal),
        { skipErrorToast: true },
      );
      expect(generationsApi.getFileBlob).toHaveBeenCalledWith(
        `photo-sets/${SET_ID}/runs/${JOB_ID}/files/result-a.png`,
        expect.any(AbortSignal),
        { skipErrorToast: true },
      );
      // задача 2 не получилась — вместо результата причина
      expect(task(2).getByText('Узел GPT вернул ошибку')).toBeInTheDocument();
      expect(viewer().queryByText('a.png')).not.toBeInTheDocument();
      expect(viewer().queryByRole('button', { name: 'Следующая задача' })).not.toBeInTheDocument();
      expect(viewer().queryByRole('table')).not.toBeInTheDocument();
    });

    it('Должен перезапускать выбранные задачи одной кнопкой рядом со «Скачать» и открывать перезапуск', async () => {
      const rerun = job({
        id: RERUN_ID,
        name: 'admin_01.11.2026_1761999999',
        status: 'queued',
        queuePosition: 1,
        prompt: 'Перекрась водолазку в синий',
        rerunOf: { jobId: JOB_ID, itemIndexes: [0, 1] },
        counts: { total: 2, pending: 2, active: 0, done: 0, failed: 0, skipped: 0 },
        items: [
          item('a.png', 'pending', { result: { name: 'a_2.png', fileId: null, deleted: false } }),
          item('b.png', 'pending', { result: { name: 'b_2.png', fileId: null, deleted: false } }),
        ],
      });
      vi.mocked(generationsApi.rerunGenerationTasks).mockResolvedValue(rerun);
      const source = job();
      vi.mocked(generationsApi.watchGenerationJob).mockImplementation((id, signal) =>
        streamOf({ type: 'snapshot', job: id === RERUN_ID ? rerun : source })(id, signal),
      );
      const router = renderApp(`/generations/history/${JOB_ID}`);
      await screen.findByRole('region', { name: 'Вход и результат' }, PAGE_LOAD);
      const user = userEvent.setup();

      // кнопка одна — на панели выбора, у задач её нет
      const toolbar = within(viewer().getByRole('toolbar', { name: 'Выбранные фото' }));
      const rerunButton = toolbar.getByRole('button', { name: /Перезапустить с новым промптом/ });
      expect(
        viewer().getAllByRole('button', { name: /Перезапустить с новым промптом/ }),
      ).toHaveLength(1);
      expect(rerunButton).toBeDisabled();
      // главное действие над выбранными — выделено
      expect(rerunButton).toHaveClass('ant-btn-primary');

      // выбрать можно и задачу без результата — она упала с ошибкой
      await user.click(task(2).getByRole('checkbox', { name: 'Выбрать задачу 2' }));
      await user.click(task(1).getByRole('checkbox', { name: 'Выбрать задачу 1' }));
      await user.click(rerunButton);
      const prompt = await screen.findByLabelText('Промпт', { selector: '#rerun-tasks_prompt' });
      expect(screen.getByText('Выбрано задач: 2')).toBeInTheDocument();
      // промпт на странице скрыт, а в окне — с него начинается правка
      expect(prompt).toHaveValue('Перекрась водолазку');
      await user.clear(prompt);
      await user.type(prompt, 'Перекрась водолазку в синий');
      await user.click(screen.getByRole('button', { name: 'Перезапустить' }));

      expect(generationsApi.rerunGenerationTasks).toHaveBeenCalledWith(JOB_ID, {
        itemIndexes: [0, 1],
        prompt: 'Перекрась водолазку в синий',
      });
      await waitFor(() =>
        expect(router.state.location.pathname).toBe(`/generations/history/${RERUN_ID}`),
      );
      // страница перезапуска: своё название и ссылка на исходную генерацию
      expect(
        await screen.findByRole('link', { name: 'исходной генерации' }, PAGE_LOAD),
      ).toHaveAttribute('href', `/generations/history/${JOB_ID}`);
      expect(screen.getByText(/Перезапуск задач 1, 2/)).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'admin_01.11.2026_1761999999' }),
      ).toBeInTheDocument();
    });

    it('Должен у перезапуска брать результат из папки исходной генерации', async () => {
      await openJob(
        job({
          id: RERUN_ID,
          rerunOf: { jobId: JOB_ID, itemIndexes: [1] },
          counts: { total: 1, pending: 0, active: 0, done: 1, failed: 0, skipped: 0 },
          items: [
            item('b.png', 'done', {
              result: { name: 'b_2.png', fileId: 'rerun-file', deleted: false },
            }),
          ],
        }),
      );

      expect(await task(1).findByRole('img', { name: 'Результат 1' })).toBeInTheDocument();
      expect(generationsApi.getFileBlob).toHaveBeenCalledWith(
        `photo-sets/${SET_ID}/runs/${JOB_ID}/files/rerun-file`,
        expect.any(AbortSignal),
        { skipErrorToast: true },
      );
      expect(screen.getByText(/Перезапуск задачи 2/)).toBeInTheDocument();
    });

    it('Должен прятать перезапуск у чужой генерации', async () => {
      await openJob(job({ canManage: false }));

      expect(await task(1).findByRole('img', { name: 'Вход 1' })).toBeInTheDocument();
      expect(
        viewer().queryByRole('button', { name: /Перезапустить с новым промптом/ }),
      ).not.toBeInTheDocument();
    });

    it('Должен открывать старую ссылку апскейла на его вкладке', async () => {
      const { router } = await openJob(
        job({ workflow: 'seedvr2-upscale', prompt: null, width: 3000, inputs: [] }),
      );

      expect(await task(1).findByRole('img', { name: 'Вход 1' })).toBeInTheDocument();
      expect(router.state.location).toMatchObject({
        pathname: '/generations/seedvr2-upscale',
        search: `?result=${JOB_ID}`,
      });
      expect(screen.getByRole('link', { name: 'Апскейл' })).toHaveAttribute(
        'href',
        '/generations/seedvr2-upscale',
      );
      expect(
        viewer().queryByRole('button', { name: /Перезапустить с новым промптом/ }),
      ).not.toBeInTheDocument();
    });

    it('Должен скачивать два выбранных результата отдельными файлами', async () => {
      const clicked: string[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        clicked.push(this.download);
      });

      try {
        const { user } = await openJob();

        // у упавшей задачи скачивать нечего
        await user.click(await task(2).findByRole('checkbox', { name: 'Выбрать задачу 2' }));
        expect(viewer().getByRole('button', { name: /Скачать/ })).toBeDisabled();
        await user.click(task(2).getByRole('checkbox', { name: 'Выбрать задачу 2' }));
        await user.click(await task(3).findByRole('checkbox', { name: 'Выбрать задачу 3' }));
        await user.click(task(1).getByRole('checkbox', { name: 'Выбрать задачу 1' }));
        expect(viewer().getByText('Выбрано: 2')).toBeInTheDocument();
        await user.click(viewer().getByRole('button', { name: /Скачать/ }));

        await waitFor(() => expect(clicked).toEqual(['a.png', 'c.png']));
        expect(generationsApi.createRunArchiveTicket).not.toHaveBeenCalled();
      } finally {
        click.mockRestore();
      }
    });

    it('Должен выгружать выбранные результаты на Яндекс Диск в папку с названием генерации', async () => {
      vi.mocked(diskApi.startDiskUpload).mockResolvedValue(diskUpload({ total: 1 }));
      const { user } = await openJob();

      // кнопка — на панели выбора, рядом со «Скачать»
      const toolbar = within(viewer().getByRole('toolbar', { name: 'Выбранные фото' }));
      const button = toolbar.getByRole('button', { name: /Выгрузить на Яндекс Диск/ });
      expect(button).toBeDisabled();
      // у упавшей задачи выгружать нечего
      await user.click(await task(2).findByRole('checkbox', { name: 'Выбрать задачу 2' }));
      expect(button).toBeDisabled();
      await user.click(task(3).getByRole('checkbox', { name: 'Выбрать задачу 3' }));
      await user.click(button);

      const folder = await screen.findByLabelText('Папка');
      expect(folder).toHaveValue('тест гипотезы 1');
      expect(screen.getByText('Фото: 1')).toBeInTheDocument();
      await user.clear(folder);
      await user.type(folder, 'Обложки/осень');
      await user.click(screen.getByRole('button', { name: 'Выгрузить' }));
      expect(
        await screen.findByText('Без символов \\ / : * ? " < > | и без точки в конце'),
      ).toBeInTheDocument();
      expect(diskApi.startDiskUpload).not.toHaveBeenCalled();

      await user.clear(folder);
      await user.type(folder, ' Обложки осень ');
      await user.click(screen.getByRole('button', { name: 'Выгрузить' }));

      expect(diskApi.startDiskUpload).toHaveBeenCalledWith({
        setId: SET_ID,
        runId: JOB_ID,
        fileIds: ['result-c.png'],
        folder: 'Обложки осень',
      });
      // фото уходят в фоне — ход в уведомлении со ссылкой на папку
      expect(await screen.findByText('Выгрузка на Яндекс Диск')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'ai_photo_studio/Обложки осень' })).toHaveAttribute(
        'href',
        diskUpload().url,
      );
      // у пользователя одна выгрузка за раз: пока она идёт, кнопка неактивна
      expect(toolbar.getByRole('button', { name: /Выгрузить на Яндекс Диск/ })).toBeDisabled();
    });

    it('Должен не давать выгрузить, пока Яндекс Диск не подключён', async () => {
      vi.mocked(diskApi.getYandexDiskStatus).mockResolvedValue({ configured: false });
      const { user } = await openJob();

      await user.click(await task(1).findByRole('checkbox', { name: 'Выбрать задачу 1' }));

      await waitFor(() =>
        expect(viewer().getByRole('button', { name: /Выгрузить на Яндекс Диск/ })).toBeDisabled(),
      );
      // скачать при этом можно
      expect(viewer().getByRole('button', { name: /Скачать/ })).toBeEnabled();
    });

    it('Должен прятать промпт и у задач воронки, а её изображения показывать один раз сверху', async () => {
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

      expect(await viewer().findAllByRole('img', { name: 'Изображение 1' })).toHaveLength(1);
      expect(await task(1).findByRole('img', { name: 'Результат 1' })).toBeInTheDocument();
      expect(screen.queryByText('Портрет у окна, мягкий свет')).not.toBeInTheDocument();
      expect(screen.queryByText('лицо.png')).not.toBeInTheDocument();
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

    it('Должен удалять выбранные результаты после подтверждения — задачи остаются в истории', async () => {
      vi.mocked(generationsApi.deleteGenerationResult).mockResolvedValue({
        run: {
          id: JOB_ID,
          name: 'тест гипотезы 1',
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

      await user.click(await task(1).findByRole('checkbox', { name: 'Выбрать задачу 1' }));
      await user.click(viewer().getByRole('button', { name: /Удалить$/ }));
      expect(await screen.findByText('Удалить 1 фото?')).toBeInTheDocument();
      await user.click((await screen.findAllByRole('button', { name: 'Удалить' })).at(-1)!);

      expect(generationsApi.deleteGenerationResult).toHaveBeenCalledWith(JOB_ID, 'result-a.png');
      expect(await screen.findByText('Удалено результатов: 1')).toBeInTheDocument();
      // задача на месте, вместо картинки — пометка
      expect(await task(1).findByText('Результат удалён')).toBeInTheDocument();
      expect(task(1).queryByRole('img', { name: 'Результат 1' })).not.toBeInTheDocument();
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

      expect(task(1).getByText('Результат удалён')).toBeInTheDocument();
      expect(generationsApi.getFileBlob).not.toHaveBeenCalledWith(
        expect.stringContaining('/runs/'),
        expect.anything(),
        expect.anything(),
      );
    });

    it('Должен не давать управлять чужой генерацией, но давать скачать', async () => {
      await openJob(job({ canManage: false }));

      expect(await task(1).findByRole('img', { name: 'Результат 1' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Удалить/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Остановить/ })).not.toBeInTheDocument();
      expect(viewer().getByRole('button', { name: /Скачать/ })).toBeInTheDocument();
    });

    it('Должен останавливать свою идущую генерацию', async () => {
      vi.mocked(generationsApi.stopGenerationJob).mockResolvedValue(job({ status: 'stopping' }));
      const { user } = await openJob(job({ status: 'running', finishedAt: null }));

      // идущую генерацию целиком не удалить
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
