import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clearCache } from 'ahooks';
import type { GenerationWorkflowName } from 'constants/generations';
import type { PhotoSetType } from 'types/gallery';
import type {
  GenerationItemType,
  GenerationJobEventType,
  GenerationJobsPageType,
  GenerationJobSummaryType,
  GenerationJobType,
  GenerationsStatusType,
} from 'types/generations';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '~/pages/(auth)/_store';
import type { GenerationDraftType } from '~/helpers/generationDraft';
import { YANDEX_DISK_STATUS_CACHE_KEY } from '~/hooks/useYandexDiskStatus';
import * as diskApi from '~/stores/diskUploadsApi';
import { useDiskUploadsStore } from '~/stores/diskUploadsStore';
import { diskUpload } from '~/test-utils/diskUpload';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as generationsApi from '../_api';
import { applyGalleryPhotosToDraft } from '../_helpers/workflowDrafts';
import { GENERATIONS_STATUS_CACHE_KEY } from '../_hooks/useGenerationsStatus';
import { generationPageTitle } from '../_navigation';

vi.mock('../_api', () => ({
  getPhotoSets: vi.fn(),
  getGenerationsStatus: vi.fn(),
  getGenerationJobs: vi.fn(),
  stopGenerationJob: vi.fn(),
  deleteGenerationJob: vi.fn(),
  startCovers: vi.fn(),
  startFunnelAdaptive: vi.fn(),
  startFunnel: vi.fn(),
  startUpscale: vi.fn(),
  createUpscaleUpload: vi.fn(),
  uploadUpscalePhotos: vi.fn(),
  watchGenerationJob: vi.fn(),
  getFileBlob: vi.fn(),
  getGenerationJob: vi.fn(),
  rerunGenerationTasks: vi.fn(),
  deleteGenerationResult: vi.fn(),
  createResultsArchiveTicket: vi.fn(),
  createRunArchiveTicket: vi.fn(),
}));

vi.mock('~/stores/diskUploadsApi', () => ({
  getYandexDiskStatus: vi.fn(),
  previewDiskUpload: vi.fn(async ({ fileIds }: { fileIds?: string[] }) => ({
    folders: ['ai_photo_studio/Джинсы/PK-001'],
    count: fileIds?.length ?? 2,
  })),
  startDiskUpload: vi.fn(),
  getDiskUploads: vi.fn(),
}));

const READY: GenerationsStatusType = {
  apiKeyConfigured: true,
  cloud: { ok: true, message: 'Comfy Cloud доступен, ключ принят' },
  queueAvailable: true,
};

const NO_KEY: GenerationsStatusType = {
  apiKeyConfigured: false,
  cloud: { ok: false, message: 'Не задан ключ ComfyUI' },
  queueAvailable: true,
};

const AUTUMN: PhotoSetType = {
  id: '0b9d6a3e-6f3c-4a59-9a8f-000000000001',
  name: 'Осень',
  section: 'product',
  categoryId: '1f3a2685-4c07-4c1f-919f-84c3e03ac2e6',
  wbFolder: null,
  path: ['Исходные фото товара', 'Джинсы', 'Осень'],
  ownerLogin: 'maria',
  canManage: true,
  photosCount: 2,
  totalBytes: 2048,
  runsCount: 0,
  createdAt: '2026-10-29T09:00:00.000Z',
};

const summary = (overrides: Partial<GenerationJobSummaryType> = {}): GenerationJobSummaryType => ({
  id: 'job-1',
  name: 'тест гипотезы 1',
  workflow: 'gpt-covers',
  status: 'running',
  ownerLogin: 'admin',
  queuePosition: null,
  results: {
    setId: AUTUMN.id,
    setName: 'Осень',
    runId: 'job-1',
    folder: 'gpt-covers_2026-10-29_10-00-00',
  },
  createdAt: '2026-10-29T10:00:00.000Z',
  startedAt: '2026-10-29T10:00:00.000Z',
  finishedAt: null,
  error: null,
  counts: { total: 2, pending: 2, active: 0, done: 0, failed: 0, skipped: 0 },
  prompt: 'Перекрась водолазку',
  width: null,
  rerunOf: null,
  canManage: true,
  ...overrides,
});

/** Задача обложек: результат — под именем исходника. */
const item = (
  label: string,
  status: GenerationItemType['status'],
  error: GenerationItemType['error'] = null,
): GenerationItemType => ({
  label,
  status,
  error,
  prompt: null,
  sources: [{ kind: 'input', field: 'baseImage' }],
  result: { name: label, fileId: null, deleted: false },
});

/** Свои последние генерации — страница истории. */
const page = (items: GenerationJobSummaryType[]): GenerationJobsPageType => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 10,
});

const job = (overrides: Partial<GenerationJobType> = {}): GenerationJobType => ({
  ...summary(),
  inputs: [{ field: 'baseImage', name: 'base.png', size: 1024 }],
  items: [item('a.png', 'pending'), item('b.jpg', 'pending')],
  ...overrides,
});

/** Поток событий: отдаёт события и висит, пока страница не закроет его. */
const streamOf = (...events: GenerationJobEventType[]) =>
  async function* (_id: string, signal: AbortSignal) {
    for (const event of events) yield event;
    await new Promise((resolve) => signal.addEventListener('abort', resolve));
  };

const renderPage = async (workflow: GenerationWorkflowName = 'gpt-covers') => {
  renderApp(`/generations/${workflow}`);
  await screen.findByRole('heading', { name: generationPageTitle(workflow) });

  return userEvent.setup();
};

/** Страница сценария с фото, отправленными из галереи. */
const renderWithDraft = async (draft: GenerationDraftType) => {
  applyGalleryPhotosToDraft(draft);
  return renderPage(draft.workflow);
};

const galleryPhoto = (name: string) => ({ id: `${name}-id`, name, setId: AUTUMN.id });

const progress = () => within(screen.getByRole('region', { name: 'Ход генерации' }));

/** Набор галереи в поле формы: открыть список и выбрать по названию. */
const chooseSet = async (user: ReturnType<typeof userEvent.setup>, label: string, name: string) => {
  await user.click(screen.getByLabelText(label));
  await user.click(await screen.findByTitle(name));
};

describe('Генерация изображений', () => {
  beforeEach(() => {
    localStorage.clear();
    // статус кэшируется на всё приложение — каждому тесту свой
    clearCache(GENERATIONS_STATUS_CACHE_KEY);
    vi.mocked(generationsApi.getGenerationsStatus).mockReset().mockResolvedValue(READY);
    clearCache(YANDEX_DISK_STATUS_CACHE_KEY);
    vi.mocked(diskApi.getYandexDiskStatus).mockReset().mockResolvedValue({ configured: true });
    vi.mocked(diskApi.startDiskUpload).mockReset().mockResolvedValue(diskUpload());
    vi.mocked(diskApi.getDiskUploads).mockReset().mockResolvedValue({ items: [] });
    useDiskUploadsStore.setState({ uploads: {}, hidden: {} });
    vi.mocked(generationsApi.getPhotoSets)
      .mockReset()
      .mockResolvedValue({
        items: [AUTUMN],
        categories: [{ id: AUTUMN.categoryId, name: 'Джинсы', setsCount: 1 }],
        usage: { usedBytes: 0, limitBytes: 1024 },
        storageConfigured: true,
      });
    vi.mocked(generationsApi.getGenerationJobs).mockReset().mockResolvedValue(page([]));
    // лента читает генерации из списка целиком
    vi.mocked(generationsApi.getGenerationJob)
      .mockReset()
      .mockImplementation(async (id) => job({ id }));
    vi.mocked(generationsApi.stopGenerationJob).mockReset();
    vi.mocked(generationsApi.startCovers).mockReset();
    vi.mocked(generationsApi.startFunnelAdaptive).mockReset();
    vi.mocked(generationsApi.startFunnel).mockReset();
    vi.mocked(generationsApi.startUpscale).mockReset();
    vi.mocked(generationsApi.createUpscaleUpload).mockReset().mockResolvedValue(AUTUMN);
    vi.mocked(generationsApi.uploadUpscalePhotos).mockReset();
    vi.mocked(generationsApi.watchGenerationJob).mockReset().mockImplementation(streamOf());
    vi.mocked(generationsApi.getFileBlob)
      .mockReset()
      .mockResolvedValue(new Blob(['x']));
    useAuthStore.getState().clearAuth();
    useAuthStore.getState().setSession(createSession());
  });

  describe('Доступ', () => {
    it('Должен открывать сценарии из группы «Генерация изображений» в бургер-меню', async () => {
      useAuthStore.getState().setSession(createSession({ login: 'maria', isAdmin: false }));
      const router = renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Открыть меню' }));
      const menu = within(screen.getByRole('complementary'));
      // группа — сразу за галереей, апскейл — последним
      expect(menu.getAllByRole('menuitem')[1]).toHaveTextContent('Генерация изображений');
      expect(
        menu
          .getAllByRole('menuitem')
          .slice(2, 6)
          .map((item) => item.textContent),
      ).toEqual(['Обложки', 'Адаптив воронки', 'Креативная воронка', 'Апскейл']);
      // за группой — история генераций всех пользователей, отдельным пунктом
      const history = menu.getAllByRole('menuitem')[6]!;
      expect(history).toHaveTextContent('История генераций');
      expect(history.closest('.ant-menu-sub')).toBeNull();

      await user.click(menu.getByRole('menuitem', { name: 'Апскейл' }));

      expect(await screen.findByRole('heading', { name: 'Апскейл (SeedVR2)' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/generations/seedvr2-upscale');
      // на странице — только настройки этого сценария
      expect(screen.getByLabelText('Минимальная ширина итогового изображения')).toBeInTheDocument();
      expect(screen.queryByLabelText('Базовое изображение')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('navigation', { name: 'Семейство модели' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Версия модели')).not.toBeInTheDocument();
    });

    it('Должен открывать первый сценарий по адресу раздела', async () => {
      const router = renderApp('/generations');

      expect(await screen.findByRole('heading', { name: 'Обложки' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/generations/nbp-covers');
    });

    it.each([
      ['nbp-funnel', 'Nano Banana 2 (Gemini 3.1 Flash Image)', 'Разрешение: 2K'],
      ['gpt-covers', 'gpt-image-2', undefined],
      ['seedream-funnel-adaptive', 'Seedream 5.5 (ByteDance)', 'Разрешение: 2K, 1776×2368 (3:4)'],
    ] as const)(
      'Должен сохранять у %s модель по умолчанию',
      async (workflow, model, resolution) => {
        await renderPage(workflow);
        expect(screen.getByLabelText('Версия модели')).toBeInTheDocument();
        expect(screen.getByText(model)).toBeVisible();
        if (resolution) expect(screen.getByText(resolution)).toBeVisible();
      },
    );

    it.each([
      ['nbp-covers', 'gpt-covers'],
      ['nbp-funnel-adaptive', 'gpt-funnel-adaptive'],
    ] as const)('Должен переключать семейство из %s', async (from, to) => {
      const router = renderApp(`/generations/${from}`);
      const user = userEvent.setup();
      const families = within(await screen.findByRole('navigation', { name: 'Семейство модели' }));
      expect(families.getAllByRole('link').map((link) => link.textContent)).toEqual([
        'Nano Banana',
        'GPT',
        'Seedream',
      ]);
      expect(families.getByRole('link', { name: 'Nano Banana' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await user.click(families.getByRole('link', { name: 'GPT' }));
      expect(await screen.findByText('gpt-image-2')).toBeVisible();
      expect(router.state.location.pathname).toBe(`/generations/${to}`);
      expect(screen.getByRole('link', { name: 'GPT' })).toHaveAttribute('aria-current', 'page');
    });

    it('Должен отправлять гостя на вход', async () => {
      useAuthStore.getState().clearAuth();
      const router = renderApp('/generations');

      expect(await screen.findByRole('button', { name: 'Войти' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/login');
      expect(generationsApi.getGenerationsStatus).not.toHaveBeenCalled();
    });
  });

  describe('Готовность Comfy Cloud', () => {
    it('Должен проверять ключ один раз и ничего не писать, если он принят', async () => {
      const user = await renderPage('nbp-covers');
      await waitFor(() => expect(generationsApi.getGenerationsStatus).toHaveBeenCalledTimes(1));
      // всё в порядке — ни надписи, ни кнопки перепроверки
      expect(screen.queryByText('Comfy Cloud доступен, ключ принят')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Проверить ещё раз/ })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
      const menu = within(screen.getByRole('complementary'));
      for (const [scenario, title] of [
        ['Адаптив воронки', 'Адаптив воронки'],
        ['Апскейл', 'Апскейл (SeedVR2)'],
        ['Креативная воронка', 'Креативная воронка'],
      ]) {
        await user.click(menu.getByRole('menuitem', { name: scenario }));
        expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
      }

      expect(generationsApi.getGenerationsStatus).toHaveBeenCalledTimes(1);
    });

    it('Должен показывать причину отказа и давать проверить ещё раз', async () => {
      vi.mocked(generationsApi.getGenerationsStatus)
        .mockResolvedValueOnce({
          apiKeyConfigured: true,
          cloud: { ok: false, message: 'Comfy Cloud недоступен' },
          queueAvailable: true,
        })
        .mockResolvedValueOnce(READY);
      const user = await renderPage();

      expect(await screen.findByText('Comfy Cloud недоступен')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Проверить ещё раз/ }));

      // ключ принят — предупреждение исчезает, ничего взамен не пишется
      await waitFor(() =>
        expect(screen.queryByText('Comfy Cloud недоступен')).not.toBeInTheDocument(),
      );
      expect(screen.queryByText('Comfy Cloud доступен, ключ принят')).not.toBeInTheDocument();
      expect(generationsApi.getGenerationsStatus).toHaveBeenCalledTimes(2);
    });

    it('Должен объяснять, что ключ не задан, и не давать запускать', async () => {
      vi.mocked(generationsApi.getGenerationsStatus).mockResolvedValue(NO_KEY);
      await renderPage();

      expect(await screen.findByText('Не задан ключ ComfyUI')).toBeInTheDocument();
      // администратору — ссылка туда, где ключ задаётся
      expect(screen.getByRole('link', { name: '«Настройках»' })).toHaveAttribute(
        'href',
        '/settings',
      );
      expect(screen.getByRole('button', { name: /Сгенерировать/ })).toBeDisabled();
    });

    it('Должен говорить пользователю, что ключ задаёт администратор, и перепроверять по кнопке', async () => {
      useAuthStore.getState().setSession(createSession({ login: 'maria', isAdmin: false }));
      vi.mocked(generationsApi.getGenerationsStatus)
        .mockResolvedValueOnce(NO_KEY)
        .mockResolvedValue(READY);
      const user = await renderPage();

      expect(
        await screen.findByText('Генерация недоступна, пока администратор не задаст ключ'),
      ).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: '«Настройках»' })).not.toBeInTheDocument();

      // администратор задал ключ — проверка ещё раз открывает запуск
      await user.click(screen.getByRole('button', { name: /Проверить ещё раз/ }));
      await waitFor(() =>
        expect(screen.queryByText('Не задан ключ ComfyUI')).not.toBeInTheDocument(),
      );
    });

    it('Должен объяснять, что очередь (Redis) недоступна, и не давать запускать', async () => {
      vi.mocked(generationsApi.getGenerationsStatus).mockResolvedValue({
        ...READY,
        queueAvailable: false,
      });
      await renderPage();

      expect(await screen.findByText('Очередь генераций недоступна')).toBeInTheDocument();
      expect(screen.getByText(/docker compose up -d/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Сгенерировать/ })).toBeDisabled();
    });
  });

  describe('Запуск', () => {
    it('Должен проверять форму до отправки теми же текстами, что бэкенд', async () => {
      const user = await renderPage('gpt-covers');

      // название генерации присваивает бэкенд — в форме его нет
      expect(screen.queryByLabelText('Название')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

      for (const text of [
        'Загрузите базовое изображение',
        'Выберите набор с фотографиями',
        'Введите промпт',
      ])
        expect(await screen.findByText(text)).toBeInTheDocument();
      expect(generationsApi.startCovers).not.toHaveBeenCalled();
    });

    it('Должен запускать обложки GPT по набору галереи и сразу показывать ход генерации', async () => {
      const started = job();
      vi.mocked(generationsApi.startCovers).mockResolvedValue(started);
      vi.mocked(generationsApi.watchGenerationJob).mockImplementation(
        streamOf(
          { type: 'snapshot', job: started },
          {
            type: 'update',
            job: summary({
              status: 'completed',
              counts: { total: 2, pending: 0, active: 0, done: 2, failed: 0, skipped: 0 },
            }),
            items: [
              { index: 0, item: item('a.png', 'done') },
              { index: 1, item: item('b.jpg', 'done') },
            ],
          },
        ),
      );
      const user = await renderPage('gpt-covers');
      const image = new File(['png'], 'base.png', { type: 'image/png' });

      await user.upload(screen.getByLabelText('Базовое изображение'), image);
      await chooseSet(user, 'Набор с фотографиями', 'Джинсы / Осень');
      await user.type(screen.getByLabelText('Промпт'), 'Перекрась водолазку');
      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

      await waitFor(() =>
        expect(generationsApi.startCovers).toHaveBeenCalledWith('gpt-covers', {
          baseImage: image,
          setId: AUTUMN.id,
          prompt: 'Перекрась водолазку',
          model: 'gpt-image-2',
        }),
      );
      expect(await screen.findByText('Генерация запущена')).toBeInTheDocument();
      expect(generationsApi.watchGenerationJob).toHaveBeenCalledWith(
        'job-1',
        expect.any(AbortSignal),
      );
      expect(await progress().findByText('2 из 2')).toBeInTheDocument();
      expect(progress().getByText('Готово', { selector: '.ant-tag' })).toBeInTheDocument();
      // ход — только счётчики: без дат, папки результатов и таблицы задач — они в истории
      expect(progress().queryByText('b.jpg')).not.toBeInTheDocument();
      expect(progress().queryByText(/Поставлена|Началась|results\//)).not.toBeInTheDocument();
      expect(progress().getByRole('link', { name: 'Вход и результаты' })).toHaveAttribute(
        'href',
        '/generations/history/job-1',
      );
    });

    it('Должен передавать выбранную версию Seedream из формы обложек', async () => {
      vi.mocked(generationsApi.startCovers).mockResolvedValue(job({ workflow: 'seedream-covers' }));
      const user = await renderPage('seedream-covers');
      const image = new File(['png'], 'base.png', { type: 'image/png' });

      await user.click(screen.getByLabelText('Версия модели'));
      await user.click(await screen.findByRole('option', { name: 'Seedream 5.0 Pro' }));
      expect(screen.getByText('Разрешение: 2K, 1728×2304 (3:4)')).toBeVisible();
      await user.upload(screen.getByLabelText('Базовое изображение'), image);
      await chooseSet(user, 'Набор с фотографиями', 'Джинсы / Осень');
      await user.type(screen.getByLabelText('Промпт'), 'Обложка');
      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

      await waitFor(() =>
        expect(generationsApi.startCovers).toHaveBeenCalledWith('seedream-covers', {
          baseImage: image,
          setId: AUTUMN.id,
          prompt: 'Обложка',
          model: 'seedream 5.0 pro',
        }),
      );
    });

    it('Должен запускать адаптив воронки Seedream той же формой, что у GPT', async () => {
      vi.mocked(generationsApi.startFunnelAdaptive).mockResolvedValue(
        job({ workflow: 'seedream-funnel-adaptive' }),
      );
      const wbSet: PhotoSetType = {
        ...AUTUMN,
        id: 'wb-set',
        section: 'wb',
        wbFolder: 'funnels',
        name: 'Шаблоны',
        path: ['Исходный контент для WB', 'Джинсы', 'Воронки', 'Шаблоны'],
      };
      vi.mocked(generationsApi.getPhotoSets).mockResolvedValue({
        items: [AUTUMN, wbSet],
        categories: [],
        usage: { usedBytes: 0, limitBytes: 1024 },
        storageConfigured: true,
      });
      const user = await renderPage('seedream-funnel-adaptive');
      await user.click(screen.getByLabelText('Набор 1'));
      expect(await screen.findByTitle('Джинсы / Воронки / Шаблоны')).toBeInTheDocument();
      expect(screen.queryByTitle('Джинсы / Осень')).not.toBeInTheDocument();
      await user.click(screen.getByTitle('Джинсы / Воронки / Шаблоны'));
      await chooseSet(user, 'Набор 2', 'Джинсы / Осень');
      await user.type(screen.getByLabelText('Промпт'), 'Адаптив');
      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

      await waitFor(() =>
        expect(generationsApi.startFunnelAdaptive).toHaveBeenCalledWith(
          'seedream-funnel-adaptive',
          expect.objectContaining({
            firstSetId: wbSet.id,
            secondSetId: AUTUMN.id,
            prompt: 'Адаптив',
          }),
        ),
      );
    });

    it('Должен подставлять фото, выбранные в галерее, и запускать генерацию только по ним', async () => {
      vi.mocked(generationsApi.startCovers).mockResolvedValue(job());
      const user = await renderWithDraft({
        workflow: 'gpt-covers',
        slot: 'set',
        setId: AUTUMN.id,
        photos: [galleryPhoto('a.jpg'), galleryPhoto('b.jpg')],
      });
      const image = new File(['png'], 'base.png', { type: 'image/png' });

      expect(await screen.findByText('Отобрано фото: 2')).toBeInTheDocument();
      await user.upload(screen.getByLabelText('Базовое изображение'), image);
      await user.type(screen.getByLabelText('Промпт'), 'Перекрась водолазку');
      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

      await waitFor(() =>
        expect(generationsApi.startCovers).toHaveBeenCalledWith('gpt-covers', {
          baseImage: image,
          setId: AUTUMN.id,
          photoIds: ['a.jpg-id', 'b.jpg-id'],
          prompt: 'Перекрась водолазку',
          model: 'gpt-image-2',
        }),
      );
    });

    it('Должен сохранять фото из разных папок при выборе набора для результатов', async () => {
      const destination = {
        ...AUTUMN,
        id: '0b9d6a3e-6f3c-4a59-9a8f-000000000002',
        name: 'Результаты',
        path: ['Исходные фото товара', 'Джинсы', 'Результаты'],
      };
      vi.mocked(generationsApi.getPhotoSets).mockResolvedValue({
        items: [AUTUMN, destination],
        categories: [],
        usage: { usedBytes: 0, limitBytes: 1024 },
        storageConfigured: true,
      });
      vi.mocked(generationsApi.startCovers).mockResolvedValue(job());
      const user = await renderWithDraft({
        workflow: 'gpt-covers',
        slot: 'set',
        setId: AUTUMN.id,
        photos: [
          galleryPhoto('a.jpg'),
          { id: 'picked-from-other-set', name: 'b.jpg', setId: 'other-set' },
        ],
      });
      expect(await screen.findByText('Фото из разных папок: 2')).toBeInTheDocument();
      await chooseSet(user, 'Набор для результатов', 'Джинсы / Результаты');
      expect(screen.getByText('Фото из разных папок: 2')).toBeInTheDocument();
      const image = new File(['png'], 'base.png', { type: 'image/png' });
      await user.upload(screen.getByLabelText('Базовое изображение'), image);
      await user.type(screen.getByLabelText('Промпт'), 'Обложка');
      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

      expect(generationsApi.startCovers).toHaveBeenCalledWith('gpt-covers', {
        baseImage: image,
        setId: destination.id,
        sourcePhotoIds: ['a.jpg-id', 'picked-from-other-set'],
        prompt: 'Обложка',
        model: 'gpt-image-2',
      });
    });

    it('Должен сохранять модель, промпт и загруженный файл при переходах и очищать их по кнопке', async () => {
      const router = renderApp('/generations/gpt-covers');
      const user = userEvent.setup();
      const image = new File(['png'], 'my-base.png', { type: 'image/png' });
      await user.upload(await screen.findByLabelText('Базовое изображение'), image);
      await user.type(screen.getByLabelText('Промпт'), 'Новый промпт');
      await user.click(screen.getByLabelText('Версия модели'));
      await user.click(await screen.findByRole('option', { name: 'gpt-image-1.5' }));

      await act(() => router.navigate('/generations/seedvr2-upscale'));
      await act(() => router.navigate('/generations/gpt-covers'));
      expect(await screen.findByText('my-base.png')).toBeInTheDocument();
      expect(screen.getByLabelText('Промпт')).toHaveValue('Новый промпт');
      expect(screen.getByText('gpt-image-1.5')).toBeVisible();

      await user.click(screen.getByRole('button', { name: 'Очистить настройки' }));
      await act(() => router.navigate('/generations/seedvr2-upscale'));
      await act(() => router.navigate('/generations/gpt-covers'));
      expect(screen.queryByText('my-base.png')).not.toBeInTheDocument();
      expect(await screen.findByLabelText('Промпт')).toHaveValue('');
      expect(screen.getByText('gpt-image-2')).toBeVisible();
    });

    it('Должен брать базовое изображение из галереи', async () => {
      vi.mocked(generationsApi.startCovers).mockResolvedValue(job());
      const user = await renderWithDraft({
        workflow: 'nbp-covers',
        slot: 'baseImage',
        setId: AUTUMN.id,
        photos: [galleryPhoto('base.jpg')],
      });

      expect(await screen.findByText('Из галереи')).toBeInTheDocument();
      await chooseSet(user, 'Набор с фотографиями', 'Джинсы / Осень');
      await user.type(screen.getByLabelText('Промпт'), 'Перекрась водолазку');
      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

      await waitFor(() =>
        expect(generationsApi.startCovers).toHaveBeenCalledWith(
          'nbp-covers',
          expect.objectContaining({ baseImage: galleryPhoto('base.jpg'), setId: AUTUMN.id }),
        ),
      );
    });

    it('Должен снимать отбор фото крестиком — генерация возьмёт весь набор', async () => {
      vi.mocked(generationsApi.startCovers).mockResolvedValue(job());
      const user = await renderWithDraft({
        workflow: 'gpt-covers',
        slot: 'set',
        setId: AUTUMN.id,
        photos: [galleryPhoto('a.jpg')],
      });

      await user.click(await screen.findByRole('button', { name: 'Взять весь набор' }));
      expect(screen.queryByText(/Отобрано фото/)).not.toBeInTheDocument();
      await user.upload(
        screen.getByLabelText('Базовое изображение'),
        new File(['png'], 'base.png', { type: 'image/png' }),
      );
      await user.type(screen.getByLabelText('Промпт'), 'Готовая обложка');
      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

      await waitFor(() => expect(generationsApi.startCovers).toHaveBeenCalled());
      expect(vi.mocked(generationsApi.startCovers).mock.calls[0]![1]).not.toHaveProperty(
        'photoIds',
        expect.anything(),
      );
    });

    it('Должен сообщать место в очереди и давать снять генерацию с неё', async () => {
      const queued = job({
        status: 'queued',
        queuePosition: 2,
        startedAt: null,
        results: { setId: AUTUMN.id, setName: 'Осень', runId: 'job-1', folder: null },
      });
      vi.mocked(generationsApi.startCovers).mockResolvedValue(queued);
      vi.mocked(generationsApi.watchGenerationJob).mockImplementation(
        streamOf({ type: 'snapshot', job: queued }),
      );
      vi.mocked(generationsApi.stopGenerationJob).mockResolvedValue(
        job({ status: 'stopped', queuePosition: null }),
      );
      const user = await renderPage('gpt-covers');

      await user.upload(
        screen.getByLabelText('Базовое изображение'),
        new File(['png'], 'base.png', { type: 'image/png' }),
      );
      await chooseSet(user, 'Набор с фотографиями', 'Джинсы / Осень');
      await user.type(screen.getByLabelText('Промпт'), 'Перекрась');
      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

      expect(await screen.findByText('Генерация в очереди: место 2')).toBeInTheDocument();
      expect(await progress().findByText('В очереди: место 2')).toBeInTheDocument();
      expect(progress().getByText(/Перед ней ещё 1/)).toBeInTheDocument();

      await user.click(progress().getByRole('button', { name: /Снять с очереди/ }));
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Снять генерацию с очереди?' }),
      );
      await user.click(dialog.getByRole('button', { name: 'Снять с очереди' }));

      expect(generationsApi.stopGenerationJob).toHaveBeenCalledWith('job-1');
    });

    it('Должен считать промпты воронки и запускать её без выбора набора для результатов', async () => {
      vi.mocked(generationsApi.startFunnel).mockResolvedValue(job({ workflow: 'nbp-funnel' }));
      const user = await renderPage('nbp-funnel');
      const image = new File(['png'], 'source.png', { type: 'image/png' });

      await user.upload(screen.getByLabelText('Изображение 1'), image);
      await user.type(
        screen.getByLabelText('Промпты'),
        'Первый{Enter}{Enter}Второй,{Enter}в две строки',
      );

      expect(screen.getByText(/Промптов: 2/)).toBeInTheDocument();
      expect(screen.queryByLabelText('Набор для результатов')).not.toBeInTheDocument();
      expect(generationsApi.getPhotoSets).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

      await waitFor(() => expect(generationsApi.startFunnel).toHaveBeenCalledOnce());
      const [input] = vi.mocked(generationsApi.startFunnel).mock.calls[0]!;
      expect(input).toMatchObject({ image1: image, prompts: 'Первый\n\nВторой,\nв две строки' });
      expect(input).not.toHaveProperty('setId');
    });

    const uploadResult = (photosCount: number) => ({
      set: { ...AUTUMN, photosCount },
      uploaded: [],
      rejected: [],
      usage: { usedBytes: 1000, limitBytes: 100000 },
    });

    it('Должен запускать апскейл по отдельному фото с шириной 3000 по умолчанию', async () => {
      vi.mocked(generationsApi.startUpscale).mockResolvedValue(
        job({ workflow: 'seedvr2-upscale' }),
      );
      vi.mocked(generationsApi.uploadUpscalePhotos).mockResolvedValue(uploadResult(1));
      const user = await renderPage('seedvr2-upscale');
      const selected = new File(['png'], 'my-photo.png', { type: 'image/png' });

      expect(screen.queryByLabelText('Набор с исходными изображениями')).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Увеличить/ }));
      expect(await screen.findByText('Выберите хотя бы одно подходящее фото')).toBeInTheDocument();
      expect(generationsApi.createUpscaleUpload).not.toHaveBeenCalled();
      await user.upload(screen.getByLabelText('Фото для обработки'), selected);
      expect(screen.getByText('Выбрано фото: 1')).toBeVisible();
      await user.click(screen.getByRole('button', { name: /Увеличить/ }));

      await waitFor(() =>
        expect(generationsApi.startUpscale).toHaveBeenCalledWith({
          setId: AUTUMN.id,
          width: 3000,
        }),
      );
      expect(generationsApi.uploadUpscalePhotos).toHaveBeenCalledWith(
        AUTUMN.id,
        [selected],
        expect.any(AbortSignal),
      );
      expect(generationsApi.getPhotoSets).not.toHaveBeenCalled();
    });

    it('Должен загружать папку частями и продолжать загрузку после сбоя', async () => {
      vi.mocked(generationsApi.startUpscale).mockResolvedValue(
        job({ workflow: 'seedvr2-upscale' }),
      );
      vi.mocked(generationsApi.uploadUpscalePhotos)
        .mockResolvedValueOnce(uploadResult(20))
        .mockRejectedValueOnce(new Error('Сбой сети'))
        .mockResolvedValueOnce(uploadResult(21));
      const router = renderApp('/generations/seedvr2-upscale');
      const user = userEvent.setup();
      const files = Array.from({ length: 21 }, (_, index) => {
        const name = index < 2 ? 'cover.png' : `photo-${index}.png`;
        const file = new File(['png'], name, { type: 'image/png' });
        Object.defineProperty(file, 'webkitRelativePath', {
          value: `folder/${String(index).padStart(2, '0')}/${name}`,
        });
        return file;
      });
      const picker = await screen.findByLabelText('Папка с фото');
      expect(picker).toHaveProperty('webkitdirectory', true);
      await user.upload(picker, files);
      expect(screen.getByText('Выбрано фото: 21')).toBeVisible();

      await user.click(screen.getByRole('button', { name: /Увеличить/ }));
      await waitFor(() => expect(generationsApi.uploadUpscalePhotos).toHaveBeenCalledTimes(2));
      expect(generationsApi.startUpscale).not.toHaveBeenCalled();

      await act(() => router.navigate('/generations/gpt-covers'));
      await act(() => router.navigate('/generations/seedvr2-upscale'));
      expect(await screen.findByText('Выбрано фото: 21')).toBeVisible();
      await user.click(screen.getByRole('button', { name: /Увеличить/ }));
      await waitFor(() => expect(generationsApi.startUpscale).toHaveBeenCalledOnce());

      const batches = vi
        .mocked(generationsApi.uploadUpscalePhotos)
        .mock.calls.map(([, batch]) => batch);
      expect(batches.map((batch) => batch.length)).toEqual([20, 1, 1]);
      expect(batches[0]?.slice(0, 2).map(({ name }) => name)).toEqual(['cover.png', 'cover_2.png']);
      expect(batches[2]?.[0]).toBe(files[20]);
      expect(generationsApi.createUpscaleUpload).toHaveBeenCalledOnce();
    });
  });

  describe('Ход генерации', () => {
    it('Должен показывать идущую генерацию и мягко останавливать её после подтверждения', async () => {
      vi.mocked(generationsApi.getGenerationJobs).mockResolvedValue(page([summary()]));
      vi.mocked(generationsApi.watchGenerationJob).mockImplementation(
        streamOf({
          type: 'snapshot',
          job: job({
            counts: { total: 2, pending: 0, active: 1, done: 1, failed: 0, skipped: 0 },
            items: [item('a.png', 'done'), item('b.jpg', 'running')],
          }),
        }),
      );
      vi.mocked(generationsApi.stopGenerationJob).mockResolvedValue(job({ status: 'stopping' }));
      const user = await renderPage();

      expect(await progress().findByText('1 из 2')).toBeInTheDocument();
      expect(progress().getByText('Идёт', { selector: '.ant-tag' })).toBeInTheDocument();
      // одна генерация за раз — форма выключена, пока эта идёт
      expect(
        screen.getByText('У вас уже есть генерация в очереди или в работе'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Сгенерировать/ })).toBeDisabled();

      await user.click(progress().getByRole('button', { name: /Остановить/ }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Остановить генерацию?' }));
      expect(dialog.getByText(/уже в работе, завершатся и сохранятся/)).toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Остановить' }));

      expect(generationsApi.stopGenerationJob).toHaveBeenCalledWith('job-1');
    });

    it('Должен показывать причину, прервавшую генерацию, и сколько задач не запущено', async () => {
      vi.mocked(generationsApi.getGenerationJobs).mockResolvedValue(
        page([summary({ status: 'failed' })]),
      );
      vi.mocked(generationsApi.watchGenerationJob).mockImplementation(
        streamOf({
          type: 'snapshot',
          job: job({
            status: 'failed',
            error: {
              message: 'На аккаунте Comfy закончились кредиты',
              details: 'Пополните баланс на platform.comfy.org и запустите генерацию снова',
            },
            counts: { total: 2, pending: 0, active: 0, done: 0, failed: 1, skipped: 1 },
            items: [
              item('a.png', 'failed', { message: 'На аккаунте Comfy закончились кредиты' }),
              item('b.jpg', 'skipped'),
            ],
          }),
        }),
      );
      await renderPage();

      const alert = await progress().findByRole('alert');
      expect(alert).toHaveTextContent('На аккаунте Comfy закончились кредиты');
      expect(alert).toHaveTextContent('Пополните баланс на platform.comfy.org');
      expect(
        progress().getByText('Прервана ошибкой', { selector: '.ant-tag' }),
      ).toBeInTheDocument();
      expect(progress().getByText('Не запущены')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Остановить/ })).not.toBeInTheDocument();
    });
  });

  describe('Лента результатов', () => {
    const done = (label: string, fileId = `${label}-file`): GenerationItemType => ({
      ...item(label, 'done'),
      result: { name: label, fileId, deleted: false },
    });

    /** Две генерации обложек: идущая и закончившаяся; своя лента — по сценарию. */
    const RUNNING = job({
      id: 'job-2',
      name: 'Обложки лето',
      status: 'running',
      results: { ...summary().results, runId: 'job-2' },
      items: [done('a.png', 'job-2-a'), item('b.jpg', 'running'), item('c.png', 'pending')],
    });
    const FINISHED = job({
      id: 'job-1',
      name: 'Обложки весна',
      status: 'completed',
      items: [done('a.png', 'job-1-a'), item('b.jpg', 'failed', { message: 'Узел GPT упал' })],
    });

    const feed = () => within(screen.getByRole('region', { name: /последние генерации/i }));
    const pack = (name: string) => within(feed().getByRole('group', { name }));
    const toolbar = () => within(screen.getByRole('toolbar', { name: 'Выбранные результаты' }));

    it('Должен листать старые результаты апскейла и открывать их на той же вкладке', async () => {
      const newest = job({
        id: 'upscale-newest',
        workflow: 'seedvr2-upscale',
        name: 'Свежий апскейл',
        status: 'completed',
        items: [done('new.png')],
      });
      const older = job({
        id: 'upscale-older',
        workflow: 'seedvr2-upscale',
        name: 'Прошлый апскейл',
        status: 'completed',
        items: [done('older.png')],
      });
      vi.mocked(generationsApi.getGenerationJobs).mockImplementation(async (query) =>
        query.workflow === 'seedvr2-upscale'
          ? { ...page([query.page === 1 ? newest : older]), total: 11, page: query.page }
          : page([]),
      );
      vi.mocked(generationsApi.getGenerationJob).mockImplementation(async (id) =>
        id === newest.id ? newest : older,
      );
      vi.mocked(generationsApi.watchGenerationJob).mockImplementation(
        streamOf({ type: 'snapshot', job: older }),
      );
      const router = renderApp('/generations/seedvr2-upscale');
      const user = userEvent.setup();
      const results = within(await screen.findByRole('region', { name: 'Результаты' }));
      expect(await results.findByRole('link', { name: 'Свежий апскейл' })).toBeInTheDocument();
      expect(results.queryByRole('link', { name: 'Вся история' })).not.toBeInTheDocument();

      await user.click(results.getByTitle('2'));
      await user.click(await results.findByRole('link', { name: 'Прошлый апскейл' }));
      expect(await screen.findByRole('heading', { name: 'Прошлый апскейл' })).toBeInTheDocument();
      expect(router.state.location).toMatchObject({
        pathname: '/generations/seedvr2-upscale',
        search: '?result=upscale-older',
      });
    });

    const givenFeed = (...jobs: GenerationJobType[]) => {
      vi.mocked(generationsApi.getGenerationJobs).mockImplementation(async (query) =>
        page(query.workflow ? jobs.filter(({ workflow }) => workflow === query.workflow) : []),
      );
      vi.mocked(generationsApi.getGenerationJob).mockImplementation(async (id) =>
        jobs.find((current) => current.id === id)!,
      );
    };

    const renderFeed = async () => {
      const user = await renderPage();
      await feed().findByRole('group', { name: 'Обложки весна' });

      return user;
    };

    beforeEach(() => {
      vi.mocked(generationsApi.getGenerationJob).mockReset();
      vi.mocked(generationsApi.rerunGenerationTasks).mockReset();
      vi.mocked(generationsApi.deleteGenerationResult)
        .mockReset()
        .mockResolvedValue({ usage: { usedBytes: 0, limitBytes: 1024 } } as Awaited<
          ReturnType<typeof generationsApi.deleteGenerationResult>
        >);
      vi.mocked(generationsApi.createResultsArchiveTicket).mockReset().mockResolvedValue({
        ticket: 'ticket-1',
        expiresAt: '2026-10-29T10:01:00.000Z',
      });
      givenFeed(RUNNING, FINISHED);
    });

    it('Должен показывать результаты генераций сценария плитками — по генерациям, идущие «В работе»', async () => {
      useAuthStore.getState().setSession(createSession({ login: 'maria', isAdmin: false }));
      await renderFeed();

      // пользователю — только свои генерации этого сценария
      expect(generationsApi.getGenerationJobs).toHaveBeenCalledWith({
        page: 1,
        pageSize: 10,
        workflow: 'gpt-covers',
        mine: true,
      });
      expect(screen.getByRole('region', { name: 'Мои последние генерации' })).toBeInTheDocument();
      expect(await pack('Обложки лето').findByRole('img', { name: 'a.png' })).toBeInTheDocument();
      expect(pack('Обложки лето').getByText('В работе')).toBeInTheDocument();
      expect(pack('Обложки лето').getByText('В очереди')).toBeInTheDocument();
      expect(pack('Обложки весна').getByText('Ошибка')).toBeInTheDocument();
      // идущее и ждущее не выбрать — с ним пока нечего делать
      expect(pack('Обложки лето').getAllByRole('checkbox')).toHaveLength(1);
      expect(pack('Обложки весна').getAllByRole('checkbox')).toHaveLength(2);
    });

    it('Должен показывать администратору генерации всех', async () => {
      await renderFeed();

      expect(generationsApi.getGenerationJobs).toHaveBeenCalledWith({
        page: 1,
        pageSize: 10,
        workflow: 'gpt-covers',
      });
      expect(screen.getByRole('region', { name: 'Последние генерации' })).toBeInTheDocument();
    });

    it('Должен скачивать, выгружать и удалять выбранные из разных генераций, а перегенерировать — нет', async () => {
      const clicked: string[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        clicked.push(this.download);
      });
      vi.mocked(diskApi.startDiskUpload).mockResolvedValue(diskUpload());

      try {
        const user = await renderFeed();

        await user.click(pack('Обложки лето').getByRole('checkbox', { name: 'Выбрать «a.png»' }));
        await user.click(pack('Обложки весна').getByRole('checkbox', { name: 'Выбрать «a.png»' }));
        expect(toolbar().getByText('Выбрано: 2')).toBeInTheDocument();
        expect(
          toolbar().getByRole('button', { name: /Отправить на перегенерацию/ }),
        ).toBeDisabled();

        // отдельными файлами из обеих генераций
        await user.click(toolbar().getByRole('button', { name: /Скачать/ }));
        await waitFor(() => expect(clicked).toEqual(['a.png', 'a.png']));
        expect(generationsApi.createResultsArchiveTicket).not.toHaveBeenCalled();

        // одной выгрузкой — без набора и генерации
        await user.click(toolbar().getByRole('button', { name: /Отправить на Яндекс Диск/ }));
        const upload = within(
          (await screen.findByText('Фото: 2')).closest<HTMLElement>('.ant-modal')!,
        );
        expect(await upload.findByText('ai_photo_studio/Джинсы/PK-001/')).toBeInTheDocument();
        expect(diskApi.previewDiskUpload).toHaveBeenCalledWith({ fileIds: ['job-2-a', 'job-1-a'] });
        await user.click(upload.getByRole('button', { name: 'Выгрузить' }));
        expect(diskApi.startDiskUpload).toHaveBeenCalledWith({
          fileIds: ['job-2-a', 'job-1-a'],
        });

        await user.click(toolbar().getByRole('button', { name: /Удалить/ }));
        await user.click(
          within(await screen.findByRole('tooltip', { name: /Удалить 2 фото\?/ })).getByRole(
            'button',
            { name: 'Удалить' },
          ),
        );
        await waitFor(() => expect(generationsApi.deleteGenerationResult).toHaveBeenCalledTimes(2));
        expect(generationsApi.deleteGenerationResult).toHaveBeenCalledWith('job-2', 'job-2-a');
        expect(generationsApi.deleteGenerationResult).toHaveBeenCalledWith('job-1', 'job-1-a');
        expect(await pack('Обложки весна').findByText('Удалён')).toBeInTheDocument();
        expect(
          screen.queryByRole('toolbar', { name: 'Выбранные результаты' }),
        ).not.toBeInTheDocument();
      } finally {
        click.mockRestore();
      }
    });

    it('Должен перегенерировать выбранные задачи одной генерации — и упавшие — с новым промптом', async () => {
      vi.mocked(generationsApi.rerunGenerationTasks).mockResolvedValue(
        job({ id: 'rerun-1', status: 'queued', queuePosition: 1 }),
      );
      const user = await renderFeed();

      await user.click(pack('Обложки весна').getByRole('checkbox', { name: 'Выбрать «a.png»' }));
      await user.click(pack('Обложки весна').getByRole('checkbox', { name: 'Выбрать «b.jpg»' }));
      await user.click(toolbar().getByRole('button', { name: /Отправить на перегенерацию/ }));
      const prompt = await screen.findByLabelText('Промпт', { selector: '#rerun-tasks_prompt' });
      expect(prompt).toHaveValue('Перекрась водолазку');
      await user.clear(prompt);
      await user.type(prompt, 'Перекрась водолазку в синий');
      await user.click(screen.getByRole('button', { name: 'Перезапустить' }));

      expect(generationsApi.rerunGenerationTasks).toHaveBeenCalledWith('job-1', {
        itemIndexes: [0, 1],
        prompt: 'Перекрась водолазку в синий',
      });
      // выбор снят — перегенерация уже в ленте и в ходе
      await waitFor(() =>
        expect(
          screen.queryByRole('toolbar', { name: 'Выбранные результаты' }),
        ).not.toBeInTheDocument(),
      );
    });

    it('Выбирает все готовые фото генерации, включая скрытые, и сохраняет выбор другой генерации', async () => {
      const photos = Array.from({ length: 65 }, (_, i) => done(`фото-${i}.png`));
      givenFeed(RUNNING, { ...FINISHED, items: [...photos, item('ошибка.png', 'failed')] });
      const user = await renderFeed();
      const whole = feed().getByRole('checkbox', {
        name: 'Выбрать все фото генерации «Обложки весна»',
      });
      await user.click(
        pack('Обложки весна').getByRole('checkbox', { name: 'Выбрать «фото-0.png»' }),
      );
      expect(whole).toBePartiallyChecked();
      await user.click(whole);
      expect(whole).toBeChecked();
      expect(toolbar().getByText('Выбрано: 65')).toBeInTheDocument();
      expect(toolbar().getByRole('button', { name: /Отправить на перегенерацию/ })).toBeEnabled();
      await user.click(
        feed().getByRole('checkbox', { name: 'Выбрать все фото генерации «Обложки лето»' }),
      );
      expect(toolbar().getByText('Выбрано: 66')).toBeInTheDocument();
      await user.click(whole);
      expect(whole).not.toBeChecked();
      expect(toolbar().getByText('Выбрано: 1')).toBeInTheDocument();
    });

    it('Должен снимать выбор кнопкой', async () => {
      const user = await renderFeed();

      await user.click(pack('Обложки весна').getByRole('checkbox', { name: 'Выбрать «a.png»' }));
      await user.click(toolbar().getByRole('button', { name: 'Снять выбор' }));

      expect(
        screen.queryByRole('toolbar', { name: 'Выбранные результаты' }),
      ).not.toBeInTheDocument();
      expect(
        pack('Обложки весна').getByRole('checkbox', { name: 'Выбрать «a.png»' }),
      ).not.toBeChecked();
    });

    it('Должен открывать задачу окном: вход, промпт и результат — промпт копировать, скрыть, поправить и перегенерировать', async () => {
      vi.mocked(generationsApi.rerunGenerationTasks).mockResolvedValue(
        job({ id: 'rerun-1', status: 'queued', queuePosition: 1 }),
      );
      const user = await renderFeed();

      await user.click(
        await pack('Обложки весна').findByRole('button', { name: 'Открыть «a.png»' }),
      );
      const dialog = within(await screen.findByRole('dialog', { name: 'Обложки весна' }));
      expect(dialog.getByText('Обложки (GPT) · задача 1: a.png')).toBeInTheDocument();
      // вход и результат — одной строкой
      expect(dialog.getByRole('region', { name: 'Вход: Базовое изображение' })).toBeInTheDocument();
      expect(
        await within(dialog.getByRole('region', { name: 'Результат' })).findByRole('img', {
          name: 'Результат: a.png',
        }),
      ).toBeInTheDocument();
      expect(generationsApi.getFileBlob).toHaveBeenCalledWith(
        `photo-sets/${AUTUMN.id}/runs/job-1/files/job-1-a`,
        expect.any(AbortSignal),
        { skipErrorToast: true },
      );

      // промпт по умолчанию скрыт — окно про фото; скопировать можно и скрытый
      expect(dialog.queryByLabelText('Промпт')).not.toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: /Копировать/ }));
      expect(await navigator.clipboard.readText()).toBe('Перекрась водолазку');
      await user.click(dialog.getByRole('button', { name: /Показать/ }));
      expect(dialog.getByLabelText('Промпт')).toHaveValue('Перекрась водолазку');
      await user.click(dialog.getByRole('button', { name: /Скрыть/ }));
      expect(dialog.queryByLabelText('Промпт')).not.toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: /Показать/ }));

      // генерацию — в историю
      expect(dialog.getByRole('link', { name: /Открыть генерацию/ })).toHaveAttribute(
        'href',
        '/generations/history/job-1',
      );

      await user.clear(dialog.getByLabelText('Промпт'));
      await user.type(dialog.getByLabelText('Промпт'), 'Перекрась в зелёный');
      await user.click(dialog.getByRole('button', { name: /Отправить на перегенерацию/ }));

      expect(generationsApi.rerunGenerationTasks).toHaveBeenCalledWith('job-1', {
        itemIndexes: [0],
        prompt: 'Перекрась в зелёный',
      });
    });

    it('Должен листать готовые фото в открытом окне и пропускать упавшие задачи', async () => {
      givenFeed(RUNNING, {
        ...FINISHED,
        items: [...FINISHED.items, done('c.png', 'job-1-c')],
      });
      const user = await renderFeed();
      await user.click(
        await pack('Обложки весна').findByRole('button', { name: 'Открыть «a.png»' }),
      );
      const dialogElement = await screen.findByRole('dialog', { name: 'Обложки весна' });
      const dialog = within(dialogElement);
      await waitFor(() =>
        expect(dialog.getByRole('group', { name: 'Навигация по фото' })).toHaveFocus(),
      );
      await user.keyboard('{ArrowRight}');
      expect(await dialog.findByRole('img', { name: 'Результат: c.png' })).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Следующее фото' })).toBeDisabled();
      await user.click(dialog.getByRole('button', { name: 'Предыдущее фото' }));
      expect(await dialog.findByRole('img', { name: 'Результат: a.png' })).toBeInTheDocument();
    });

    it('Должен скачивать фото из окна под его именем', async () => {
      const saved: string[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        saved.push(this.download);
      });

      try {
        const user = await renderFeed();

        await user.click(
          await pack('Обложки весна').findByRole('button', { name: 'Открыть «a.png»' }),
        );
        const dialog = within(await screen.findByRole('dialog', { name: 'Обложки весна' }));
        await user.click(dialog.getByRole('button', { name: /Скачать фото/ }));

        await waitFor(() => expect(saved).toEqual(['a.png']));
      } finally {
        click.mockRestore();
      }
    });

    it('Должен показывать в окне упавшей задачи причину и не давать скачать', async () => {
      const user = await renderFeed();

      await user.click(pack('Обложки весна').getByRole('button', { name: 'Открыть «b.jpg»' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Обложки весна' }));

      expect(dialog.getByText('Узел GPT упал')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: /Скачать фото/ })).toBeDisabled();
      // упавшую можно перегенерировать
      expect(dialog.getByRole('button', { name: /Отправить на перегенерацию/ })).toBeEnabled();
    });

    it('Должен не давать перегенерировать задачу идущей генерации', async () => {
      const user = await renderFeed();

      await user.click(
        await pack('Обложки лето').findByRole('button', { name: 'Открыть «b.jpg»' }),
      );
      const dialog = within(await screen.findByRole('dialog', { name: 'Обложки лето' }));

      expect(dialog.getAllByText('В работе').length).toBeGreaterThan(0);
      expect(dialog.getByRole('button', { name: /Отправить на перегенерацию/ })).toBeDisabled();
    });
  });
});
