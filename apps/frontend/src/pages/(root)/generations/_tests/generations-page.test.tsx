import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clearCache } from 'ahooks';
import { GENERATION_WORKFLOW_TITLES, type GenerationWorkflowName } from 'constants/generations';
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
import type { GenerationDraftStateType, GenerationDraftType } from '~/helpers/generationDraft';
import { YANDEX_DISK_STATUS_CACHE_KEY } from '~/hooks/useYandexDiskStatus';
import * as diskApi from '~/stores/diskUploadsApi';
import { useDiskUploadsStore } from '~/stores/diskUploadsStore';
import { diskUpload } from '~/test-utils/diskUpload';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as generationsApi from '../_api';
import { GENERATIONS_STATUS_CACHE_KEY } from '../_hooks/useGenerationsStatus';

vi.mock('../_api', () => ({
  getPhotoSets: vi.fn(),
  getGenerationsStatus: vi.fn(),
  getGenerationJobs: vi.fn(),
  stopGenerationJob: vi.fn(),
  startCovers: vi.fn(),
  startFunnelAdaptive: vi.fn(),
  startFunnel: vi.fn(),
  startUpscale: vi.fn(),
  watchGenerationJob: vi.fn(),
  getFileBlob: vi.fn(),
  createRunArchiveTicket: vi.fn(),
}));

vi.mock('~/stores/diskUploadsApi', () => ({
  getYandexDiskStatus: vi.fn(),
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
  await screen.findByRole('heading', { name: GENERATION_WORKFLOW_TITLES[workflow] });

  return userEvent.setup();
};

/** Страница сценария с фото, отправленными из галереи. */
const renderWithDraft = async (draft: GenerationDraftType) => {
  const state: GenerationDraftStateType = { generationDraft: draft };
  renderApp({ pathname: `/generations/${draft.workflow}`, state });
  await screen.findByRole('heading', { name: GENERATION_WORKFLOW_TITLES[draft.workflow] });

  return userEvent.setup();
};

const galleryPhoto = (name: string) => ({ id: `${name}-id`, name, setId: AUTUMN.id });

const NAME = 'admin_29.10.2026_1761732000';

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
    vi.mocked(generationsApi.stopGenerationJob).mockReset();
    vi.mocked(generationsApi.startCovers).mockReset();
    vi.mocked(generationsApi.startFunnel).mockReset();
    vi.mocked(generationsApi.startUpscale).mockReset();
    vi.mocked(generationsApi.watchGenerationJob).mockReset().mockImplementation(streamOf());
    vi.mocked(generationsApi.getFileBlob)
      .mockReset()
      .mockResolvedValue(new Blob(['x']));
    useAuthStore.getState().setSession(createSession());
  });

  describe('Доступ', () => {
    it('Должен открывать сценарии из группы «Генерация изображений» в бургер-меню', async () => {
      useAuthStore.getState().setSession(createSession({ login: 'maria', isAdmin: false }));
      const router = renderApp('/');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: 'Открыть меню' }));
      const menu = within(screen.getByRole('complementary'));
      // группа — первый пункт меню, сценарии в ней — вкладки Python-версии по порядку
      expect(menu.getAllByRole('menuitem')[0]).toHaveTextContent('Генерация изображений');
      expect(
        menu
          .getAllByRole('menuitem')
          .slice(1, 7)
          .map((item) => item.textContent),
      ).toEqual([
        'Обложки (Nano Banana 2)',
        'Адаптив воронки (Nano Banana 2)',
        'Воронка (Nano Banana 2)',
        'Обложки (GPT)',
        'Адаптив воронки (GPT)',
        'Апскейл (SeedVR2)',
      ]);
      // за группой — история генераций всех пользователей, отдельным пунктом
      const history = menu.getAllByRole('menuitem')[7]!;
      expect(history).toHaveTextContent('История генераций');
      expect(history.closest('.ant-menu-sub')).toBeNull();

      await user.click(menu.getByRole('menuitem', { name: 'Апскейл (SeedVR2)' }));

      expect(await screen.findByRole('heading', { name: 'Апскейл (SeedVR2)' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/generations/seedvr2-upscale');
      // на странице — только настройки этого сценария
      expect(screen.getByLabelText('Минимальная ширина итогового изображения')).toBeInTheDocument();
      expect(screen.queryByLabelText('Базовое изображение')).not.toBeInTheDocument();
      expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    });

    it('Должен открывать первый сценарий по адресу раздела', async () => {
      const router = renderApp('/generations');

      expect(
        await screen.findByRole('heading', { name: 'Обложки (Nano Banana 2)' }),
      ).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/generations/nbp-covers');
    });

    it.each([
      ['nbp-funnel', ['Модель: Nano Banana 2 (Gemini 3.1 Flash Image)', 'Разрешение: 2K']],
      ['gpt-covers', ['Модель: GPT Image 2']],
      ['seedvr2-upscale', ['Модель: SeedVR2 7B (fp8)']],
    ] as const)('Должен показывать в шапке %s модель и разрешение', async (workflow, tags) => {
      await renderPage(workflow);

      const shown = Array.from(document.querySelectorAll('.ant-tag'), (tag) => tag.textContent);
      for (const tag of tags) expect(shown).toContain(tag);
      // чего у модели нет, того и не пишем; качество не показываем вовсе
      expect(shown.filter((text) => /^(Разрешение|Качество):/.test(text ?? ''))).toHaveLength(
        tags.length - 1,
      );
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
      for (const scenario of ['Обложки (GPT)', 'Апскейл (SeedVR2)', 'Воронка (Nano Banana 2)']) {
        await user.click(menu.getByRole('menuitem', { name: scenario }));
        expect(await screen.findByRole('heading', { name: scenario })).toBeInTheDocument();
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
        }),
      );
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
      vi.mocked(generationsApi.startUpscale).mockResolvedValue(
        job({ workflow: 'seedvr2-upscale' }),
      );
      const user = await renderWithDraft({
        workflow: 'seedvr2-upscale',
        slot: 'set',
        setId: AUTUMN.id,
        photos: [galleryPhoto('a.jpg')],
      });

      await user.click(await screen.findByRole('button', { name: 'Взять весь набор' }));
      expect(screen.queryByText(/Отобрано фото/)).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Увеличить/ }));

      await waitFor(() => expect(generationsApi.startUpscale).toHaveBeenCalled());
      expect(vi.mocked(generationsApi.startUpscale).mock.calls[0]![0]).not.toHaveProperty(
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

    it('Должен считать промпты воронки так же, как бэкенд', async () => {
      const user = await renderPage('nbp-funnel');

      await user.type(
        screen.getByLabelText('Промпты'),
        'Первый{Enter}{Enter}Второй,{Enter}в две строки',
      );

      expect(screen.getByText(/Промптов: 2/)).toBeInTheDocument();
    });

    it('Должен запускать апскейл по набору с шириной 3000 по умолчанию', async () => {
      vi.mocked(generationsApi.startUpscale).mockResolvedValue(
        job({ workflow: 'seedvr2-upscale' }),
      );
      const user = await renderPage('seedvr2-upscale');

      // одновременных задач больше не выбирают: у всех сценариев по 5
      expect(screen.queryByText('Одновременных генераций')).not.toBeInTheDocument();
      await chooseSet(user, 'Набор с исходными изображениями', 'Джинсы / Осень');
      await user.click(screen.getByRole('button', { name: /Увеличить/ }));

      await waitFor(() =>
        expect(generationsApi.startUpscale).toHaveBeenCalledWith({
          setId: AUTUMN.id,
          width: 3000,
        }),
      );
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
      expect(
        within(screen.getByRole('region', { name: 'Мои последние генерации' })).getByText(
          'готово 1 из 2',
        ),
      ).toBeInTheDocument();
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

    it('Должен показывать свои генерации по названию и открывать их результаты окном', async () => {
      vi.mocked(generationsApi.getGenerationJobs).mockResolvedValue(
        page([
          summary({ id: 'job-2', workflow: 'seedvr2-upscale', status: 'completed' }),
          summary({ id: 'job-1', name: 'Обложки весна', status: 'completed' }),
        ]),
      );
      const done = (label: string): GenerationItemType => ({
        ...item(label, 'done'),
        result: { name: label, fileId: `${label}-file`, deleted: false },
      });
      vi.mocked(generationsApi.watchGenerationJob).mockImplementation((id, signal) =>
        streamOf({
          type: 'snapshot',
          job: job({
            id,
            name: id === 'job-1' ? 'Обложки весна' : NAME,
            status: 'completed',
            items: [done('a.png'), item('b.jpg', 'failed'), done('c.png')],
          }),
        })(id, signal),
      );
      vi.mocked(generationsApi.createRunArchiveTicket).mockResolvedValue({
        ticket: 'ticket-1',
        expiresAt: '2026-10-29T10:01:00.000Z',
      });
      // jsdom не скачивает: запоминаем ссылку, по которой браузер пошёл бы сам
      const clicked: string[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        clicked.push(this.getAttribute('href')!);
      });

      try {
        // по умолчанию в ходе — последняя генерация открытого сценария
        const user = await renderPage('seedvr2-upscale');
        await waitFor(() =>
          expect(generationsApi.watchGenerationJob).toHaveBeenCalledWith(
            'job-2',
            expect.any(AbortSignal),
          ),
        );

        await user.click(await screen.findByRole('button', { name: /^Обложки весна, / }));

        // результаты — крупной сеткой, без имён файлов; выбранные скачиваются архивом
        const results = within(await screen.findByRole('dialog', { name: 'Обложки весна' }));
        expect(await results.findAllByRole('img', { name: /\.png$/ })).toHaveLength(2);
        expect(results.queryByText('a.png')).not.toBeInTheDocument();
        expect(generationsApi.getFileBlob).toHaveBeenCalledWith(
          `photo-sets/${AUTUMN.id}/runs/job-1/files/c.png-file`,
          expect.any(AbortSignal),
          { skipErrorToast: true },
        );
        await user.click(results.getByRole('checkbox', { name: 'Выбрать «c.png»' }));
        await user.click(results.getByRole('button', { name: /Скачать/ }));

        expect(generationsApi.createRunArchiveTicket).toHaveBeenCalledWith(AUTUMN.id, 'job-1', [
          'c.png-file',
        ]);
        await waitFor(() =>
          expect(clicked).toEqual([
            `/api/photo-sets/${AUTUMN.id}/runs/job-1/archive?ticket=ticket-1`,
          ]),
        );
        // ход тоже переключился на выбранную
        expect(generationsApi.watchGenerationJob).toHaveBeenCalledWith(
          'job-1',
          expect.any(AbortSignal),
        );

        // рядом со «Скачать» — выгрузка тех же выбранных на Яндекс Диск, в папку с названием генерации
        await user.click(results.getByRole('button', { name: /Выгрузить на Яндекс Диск/ }));
        const upload = within(
          (await screen.findByText('Фото: 1')).closest<HTMLElement>('.ant-modal')!,
        );
        expect(upload.getByLabelText('Папка')).toHaveValue('Обложки весна');
        await user.click(upload.getByRole('button', { name: 'Выгрузить' }));
        expect(diskApi.startDiskUpload).toHaveBeenCalledWith({
          setId: AUTUMN.id,
          runId: 'job-1',
          fileIds: ['c.png-file'],
          folder: 'Обложки весна',
        });
      } finally {
        click.mockRestore();
      }
    });
  });
});
