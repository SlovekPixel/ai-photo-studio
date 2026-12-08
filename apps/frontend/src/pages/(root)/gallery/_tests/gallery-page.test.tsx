import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clearCache } from 'ahooks';
import type {
  CategoryType,
  PhotoSetDetailsType,
  PhotoSetsListType,
  PhotoSetType,
  PhotoType,
  ResultRunType,
} from 'types/gallery';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { YANDEX_DISK_STATUS_CACHE_KEY } from '~/hooks/useYandexDiskStatus';
import { useAuthStore } from '~/pages/(auth)/_store';
import * as diskApi from '~/stores/diskUploadsApi';
import { useDiskUploadsStore } from '~/stores/diskUploadsStore';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { diskUpload } from '~/test-utils/diskUpload';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as generationsApi from '../../generations/_api';
import { getWorkflowDraft } from '../../generations/_helpers/workflowDrafts';
import * as galleryApi from '../_api';

vi.mock('../_api', () => ({
  getPhotoSets: vi.fn(),
  getPhotoSet: vi.fn(),
  createPhotoSet: vi.fn(),
  renamePhotoSet: vi.fn(),
  deletePhotoSet: vi.fn(),
  createCategory: vi.fn(),
  renameCategory: vi.fn(),
  deleteCategory: vi.fn(),
  uploadPhotos: vi.fn(),
  deletePhotos: vi.fn(),
  deleteResultFile: vi.fn(),
  deleteGeneration: vi.fn(),
  getFileBlob: vi.fn(),
  getResultRun: vi.fn(),
  createRunArchiveTicket: vi.fn(),
}));

// страница генерации, куда уходят выбранные фото, своих запросов не дождётся — тесту они не нужны
vi.mock('../../generations/_api', async (importOriginal) => ({
  ...(await importOriginal<typeof generationsApi>()),
  getPhotoSets: vi.fn(() => new Promise(() => {})),
  getGenerationsStatus: vi.fn(() => new Promise(() => {})),
  getGenerationJobs: vi.fn(() => new Promise(() => {})),
  createResultsArchiveTicket: vi.fn(),
  getFileBlob: vi.fn(() => new Promise(() => {})),
  createRunArchiveTicket: vi.fn(),
  startFunnelAdaptive: vi.fn(() => new Promise(() => {})),
}));

// своя сверка шкалы в шапке не отвечает: её число приходит из ответов галереи
vi.mock('~/stores/storageUsageApi', () => ({
  getStorageUsage: vi.fn(() => new Promise(() => {})),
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

const GB = 1024 ** 3;

const JEANS: CategoryType = {
  id: '1f3a2685-4c07-4c1f-919f-84c3e03ac2e6',
  name: 'Джинсы',
  setsCount: 2,
};
const POLO: CategoryType = {
  id: '5205f440-f1ce-4b6d-97af-f89c8217095d',
  name: 'Поло',
  setsCount: 0,
};

const photoSet = (name: string, overrides: Partial<PhotoSetType> = {}): PhotoSetType => ({
  id: `${name}-id`,
  name,
  section: 'product',
  categoryId: JEANS.id,
  wbFolder: null,
  path: ['Исходные фото товара', 'Джинсы', name],
  ownerLogin: 'admin',
  canManage: true,
  photosCount: 2,
  totalBytes: 2048,
  runsCount: 0,
  createdAt: '2026-10-30T10:00:00.000Z',
  ...overrides,
});

const photo = (name: string): PhotoType => ({ id: `${name}-id`, name, size: 1024 });

const details = (
  set: PhotoSetType,
  photos: PhotoType[],
  runs: ResultRunType[] = [],
): PhotoSetDetailsType => ({ ...set, photos, runs });

const resultRun = (id: string, canDelete = false): ResultRunType => ({
  id,
  name: 'тест гипотезы 1',
  folder: 'gpt-covers_2026-11-01_14-05-07',
  workflow: 'gpt-covers',
  ownerLogin: 'ivan',
  canDelete,
  filesCount: 2,
  totalBytes: 2048,
  createdAt: '2026-11-01T14:05:07.000Z',
});

const article = photoSet('PK-010');
const funnel = photoSet('Лето', {
  section: 'wb',
  wbFolder: 'funnels',
  path: ['Исходный контент для WB', 'Джинсы', 'Воронки', 'Лето'],
});

const listOf = (
  items: PhotoSetType[],
  overrides: Partial<PhotoSetsListType> = {},
): PhotoSetsListType => ({
  items,
  categories: [JEANS, POLO],
  usage: { usedBytes: GB, limitBytes: 10 * GB },
  storageConfigured: true,
  ...overrides,
});

const PRODUCT_JEANS = `/gallery?section=product&category=${JEANS.id}`;
const WB_FUNNELS = `/gallery?section=wb&category=${JEANS.id}&wb=funnels`;

/** Файл, выбранный через <input webkitdirectory>. */
const fileAt = (path: string, size?: number) => {
  const file = new File(['photo'], path.split('/').at(-1)!, { type: 'image/jpeg' });
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size });

  return file;
};

const pickedFile = (name: string) => new File(['photo'], name, { type: 'image/jpeg' });

const renderGallery = async (path = '/gallery') => {
  const router = renderApp(path);
  await screen.findByRole('heading', { name: 'Библиотека' });

  return { router, user: userEvent.setup() };
};

/** Содержимое открытой папки — без дерева слева. */
const folderView = () => within(screen.getByRole('region', { name: 'Папка' }));

/** Дерево папок слева — вся навигация галереи. */
const tree = () => within(screen.getByRole('tree', { name: 'Папки галереи' }));

/** Папка открывается кликом в дереве — заодно раскрывается. */
const openFolder = async (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(await tree().findByText(name));

// заголовок окна подтверждения antd рисует дважды — видимый и для экранного диктора
const CONFIRM_TITLE = { selector: '.ant-modal-confirm-title' };

/** Адрес открытой папки — без кодирования, как его читает страница. */
const paramsOf = (router: ReturnType<typeof renderApp>) =>
  Object.fromEntries(new URLSearchParams(router.state.location.search));

/** Последняя кнопка «Удалить» — в окне или всплывающем подтверждении, оно рисуется в конце страницы. */
const confirmDelete = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click((await screen.findAllByRole('button', { name: 'Удалить' })).at(-1)!);

const openMenuItem = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(folderView().getByRole('button', { name: 'Ещё' }));
  await user.click(await screen.findByRole('menuitem', { name: new RegExp(name) }));
};

describe('Библиотека', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeAll(() => {
    // в jsdom нет object URL — подставляем свои, по имени blob'а
    URL.createObjectURL = vi.fn((blob: Blob) => `blob:${(blob as File).name}`);
    URL.revokeObjectURL = vi.fn();
  });

  afterAll(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  beforeEach(() => {
    clearCache(YANDEX_DISK_STATUS_CACHE_KEY);
    vi.mocked(diskApi.getYandexDiskStatus).mockReset().mockResolvedValue({ configured: true });
    vi.mocked(diskApi.startDiskUpload).mockReset();
    vi.mocked(diskApi.getDiskUploads).mockReset().mockResolvedValue({ items: [] });
    useDiskUploadsStore.setState({ uploads: {}, hidden: {} });
    vi.mocked(galleryApi.getPhotoSets)
      .mockReset()
      .mockResolvedValue(listOf([article, funnel]));
    vi.mocked(galleryApi.getPhotoSet).mockReset();
    vi.mocked(galleryApi.createPhotoSet).mockReset();
    vi.mocked(galleryApi.renamePhotoSet).mockReset();
    vi.mocked(galleryApi.deletePhotoSet).mockReset().mockResolvedValue(undefined);
    vi.mocked(galleryApi.createCategory).mockReset();
    vi.mocked(galleryApi.renameCategory).mockReset();
    vi.mocked(galleryApi.deleteCategory).mockReset().mockResolvedValue(undefined);
    vi.mocked(galleryApi.uploadPhotos).mockReset();
    vi.mocked(galleryApi.deletePhotos).mockReset();
    vi.mocked(galleryApi.deleteResultFile).mockReset();
    vi.mocked(galleryApi.deleteGeneration).mockReset().mockResolvedValue(undefined);
    vi.mocked(galleryApi.getResultRun).mockReset();
    vi.mocked(galleryApi.createRunArchiveTicket).mockReset();
    // имя blob'а — последний кусок пути: по нему тест видит, какой файл показан
    vi.mocked(galleryApi.getFileBlob)
      .mockReset()
      .mockImplementation(async (path) => new File(['x'], path.split('?')[0]!.split('/').at(-1)!));
    localStorage.clear();
    useStorageUsageStore.setState({ usage: null });
    useAuthStore.getState().setSession(createSession());
  });

  it('Должен открываться из бургер-меню у обычного пользователя', async () => {
    useAuthStore
      .getState()
      .setSession(createSession({ id: 'maria-id', login: 'maria', isAdmin: false }));
    const router = renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Открыть меню' }));
    await user.click(
      within(screen.getByRole('complementary')).getByRole('menuitem', { name: /Библиотека/ }),
    );

    expect(await screen.findByRole('heading', { name: 'Библиотека' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/gallery');
  });

  it('Должен объяснять, что S3 не настроен, и не давать загружать', async () => {
    vi.mocked(galleryApi.getPhotoSets).mockResolvedValue(
      listOf([article], { storageConfigured: false }),
    );
    await renderGallery(PRODUCT_JEANS);

    expect(await screen.findByText('Хранилище S3 не настроено')).toBeInTheDocument();
    expect(folderView().getByRole('button', { name: /Загрузить артикул/ })).toBeDisabled();
  });

  describe('Папки', () => {
    it('Должен вести по папкам: раздел, подкатегория, папка WB, набор — и обратно по крошкам', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(funnel, [photo('1.jpg')]));
      const { router, user } = await renderGallery();

      await openFolder(user, 'Исходный контент для WB');
      expect(tree().getByText('Поло')).toBeInTheDocument();
      await openFolder(user, 'Джинсы');
      // в подкатегории контента WB — свои папки, они есть всегда
      expect(tree().getByText('Обложки')).toBeInTheDocument();
      await openFolder(user, 'Воронки');
      await openFolder(user, 'Лето');

      expect(await folderView().findByRole('img', { name: '1.jpg' })).toBeInTheDocument();
      expect(paramsOf(router)).toEqual({
        section: 'wb',
        category: JEANS.id,
        wb: 'funnels',
        set: funnel.id,
      });

      await user.click(folderView().getByRole('link', { name: 'Воронки' }));
      expect(paramsOf(router)).toEqual({ section: 'wb', category: JEANS.id, wb: 'funnels' });
      // папки открываются в дереве — справа подсказка, а не плитки
      expect(await folderView().findByText('Откройте папку слева')).toBeInTheDocument();
      expect(tree().getByText('Лето')).toBeInTheDocument();
    });

    it('Должен раскрывать в дереве путь к папке, открытой по ссылке', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(article, [photo('1.jpg')]));
      await renderGallery(`/gallery?set=${article.id}`);

      const tree = within(await screen.findByRole('tree', { name: 'Папки галереи' }));
      expect(await tree.findByText('PK-010')).toBeInTheDocument();
      expect(tree.getByText('Джинсы')).toBeInTheDocument();
    });

    it('Должен давать обычному пользователю только смотреть', async () => {
      useAuthStore
        .getState()
        .setSession(createSession({ id: 'maria-id', login: 'maria', isAdmin: false }));
      const readOnly = { ...article, canManage: false };
      vi.mocked(galleryApi.getPhotoSets).mockResolvedValue(listOf([readOnly]));
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(readOnly, [photo('1.jpg')]));
      const { user } = await renderGallery('/gallery?section=product');

      await tree().findByText('Джинсы');
      expect(folderView().queryByRole('button', { name: /подкатегория/ })).not.toBeInTheDocument();

      await openFolder(user, 'Джинсы');
      expect(folderView().queryByRole('button', { name: /Загрузить/ })).not.toBeInTheDocument();
      expect(folderView().queryByRole('button', { name: 'Ещё' })).not.toBeInTheDocument();

      await openFolder(user, 'PK-010');
      await folderView().findByRole('img', { name: '1.jpg' });
      expect(folderView().queryByRole('button', { name: /Добавить фото/ })).not.toBeInTheDocument();
      expect(folderView().queryByRole('button', { name: 'Удалить' })).not.toBeInTheDocument();
      await user.click(folderView().getByRole('checkbox', { name: 'Выбрать «1.jpg»' }));
      expect(screen.getByRole('button', { name: 'Отправить в генерацию' })).toBeEnabled();
    });
  });

  describe('Подкатегории', () => {
    it('Должен создавать подкатегорию — она сразу появляется в разделе', async () => {
      const shorts: CategoryType = {
        id: 'b8e2c3f4-0000-4000-8000-000000000001',
        name: 'Шорты',
        setsCount: 0,
      };
      vi.mocked(galleryApi.createCategory).mockResolvedValue(shorts);
      const { user } = await renderGallery('/gallery?section=product');
      await tree().findByText('Джинсы');
      vi.mocked(galleryApi.getPhotoSets).mockResolvedValue({
        ...listOf([article]),
        categories: [JEANS, POLO, shorts],
      });

      await user.click(folderView().getByRole('button', { name: /Новая подкатегория/ }));
      await user.type(await screen.findByLabelText('Название'), 'Шорты');
      await user.click(screen.getByRole('button', { name: 'Создать' }));

      expect(galleryApi.createCategory).toHaveBeenCalledWith({ name: 'Шорты' });
      expect(await tree().findByText('Шорты')).toBeInTheDocument();
    });

    it('Должен переименовывать подкатегорию', async () => {
      vi.mocked(galleryApi.renameCategory).mockResolvedValue({ ...JEANS, name: 'Брюки' });
      const { user } = await renderGallery(PRODUCT_JEANS);
      await tree().findByText('PK-010');
      vi.mocked(galleryApi.getPhotoSets).mockResolvedValue({
        ...listOf([article]),
        categories: [{ ...JEANS, name: 'Брюки' }, POLO],
      });

      await openMenuItem(user, 'Переименовать');
      const name = await screen.findByLabelText('Название');
      expect(name).toHaveValue('Джинсы');
      await user.clear(name);
      await user.type(name, 'Брюки');
      await user.click(screen.getByRole('button', { name: 'Сохранить' }));

      expect(galleryApi.renameCategory).toHaveBeenCalledWith(JEANS.id, { name: 'Брюки' });
      expect(
        await screen.findByText('Брюки', { selector: '.ant-breadcrumb *' }),
      ).toBeInTheDocument();
    });

    it('Должен удалять подкатегорию после подтверждения и возвращать в раздел', async () => {
      const { router, user } = await renderGallery(`/gallery?section=product&category=${POLO.id}`);
      await folderView().findByText('Пусто');
      vi.mocked(galleryApi.getPhotoSets).mockResolvedValue({
        ...listOf([article]),
        categories: [JEANS],
      });

      await openMenuItem(user, 'Удалить');
      expect(await screen.findByText('Удалить «Поло»?', CONFIRM_TITLE)).toBeInTheDocument();
      await confirmDelete(user);

      expect(galleryApi.deleteCategory).toHaveBeenCalledWith(POLO.id);
      await waitFor(() => expect(paramsOf(router)).toEqual({ section: 'product' }));
      expect(tree().queryByText('Поло')).not.toBeInTheDocument();
    });
  });

  describe('Загрузка', () => {
    it('Должен загружать артикул в подкатегорию, показывая путь, и сразу открывать его', async () => {
      const created = photoSet('PK-011', { photosCount: 0, totalBytes: 0 });
      vi.mocked(galleryApi.createPhotoSet).mockResolvedValue(created);
      let stored: PhotoType[] = [];
      vi.mocked(galleryApi.uploadPhotos).mockImplementation(async (_, files) => {
        stored = files.map(({ name }) => photo(name));

        return {
          set: { ...created, photosCount: files.length },
          uploaded: stored,
          rejected: [],
          usage: { usedBytes: GB + 10, limitBytes: 10 * GB },
        };
      });
      vi.mocked(galleryApi.getPhotoSet).mockImplementation(async () => details(created, stored));
      const { router, user } = await renderGallery(PRODUCT_JEANS);

      await user.click(await folderView().findByRole('button', { name: /Загрузить артикул/ }));
      expect(await screen.findByText('Исходные фото товара / Джинсы')).toBeInTheDocument();
      await user.upload(screen.getByLabelText('Папка с фото'), [
        fileAt('PK-011/b.jpg'),
        fileAt('PK-011/a.png'),
        fileAt('PK-011/notes.txt'),
      ]);

      expect(screen.getByLabelText('Наименование артикула')).toHaveValue('PK-011');
      expect(screen.getByText('Исходные фото товара / Джинсы / PK-011')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Загрузить' }));

      expect(galleryApi.createPhotoSet).toHaveBeenCalledWith({
        section: 'product',
        categoryId: JEANS.id,
        wbFolder: null,
        name: 'PK-011',
      });
      await waitFor(() => expect(galleryApi.uploadPhotos).toHaveBeenCalledTimes(1));
      expect(vi.mocked(galleryApi.uploadPhotos).mock.calls[0]![1].map(({ name }) => name)).toEqual([
        'a.png',
        'b.jpg',
      ]);
      expect(await screen.findByText('Загружено в «PK-011»: 2 фото')).toBeInTheDocument();
      expect(paramsOf(router)).toMatchObject({ category: JEANS.id, set: created.id });
      // фото дочитаны, как только загрузка кончилась
      expect(await folderView().findByRole('img', { name: 'a.png' })).toHaveAttribute(
        'src',
        'blob:a.png-id',
      );
    });

    it('Должен загружать папку в «Воронки» контента WB', async () => {
      const created = photoSet('Осень', { section: 'wb', wbFolder: 'funnels' });
      vi.mocked(galleryApi.createPhotoSet).mockResolvedValue(created);
      vi.mocked(galleryApi.uploadPhotos).mockResolvedValue({
        set: created,
        uploaded: [photo('a.jpg')],
        rejected: [],
        usage: { usedBytes: GB, limitBytes: 10 * GB },
      });
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(created, [photo('a.jpg')]));
      const { user } = await renderGallery(WB_FUNNELS);

      await user.click(await folderView().findByRole('button', { name: /Загрузить папку/ }));
      await user.upload(screen.getByLabelText('Папка с фото'), [fileAt('Осень/a.jpg')]);
      expect(
        screen.getByText('Исходный контент для WB / Джинсы / Воронки / Осень'),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Загрузить' }));

      expect(galleryApi.createPhotoSet).toHaveBeenCalledWith({
        section: 'wb',
        categoryId: JEANS.id,
        wbFolder: 'funnels',
        name: 'Осень',
      });
      expect(await screen.findByText('Загружено в «Осень»: 1 фото')).toBeInTheDocument();
    });

    it('Должен удалять пустой артикул и возвращать в подкатегорию, если не принято ни одного фото', async () => {
      const created = photoSet('PK-012', { photosCount: 0 });
      vi.mocked(galleryApi.createPhotoSet).mockResolvedValue(created);
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(created, []));
      vi.mocked(galleryApi.uploadPhotos).mockResolvedValue({
        set: created,
        uploaded: [],
        rejected: [{ name: 'a.jpg', reason: 'Файл не похож на изображение PNG, JPEG или WebP' }],
        usage: { usedBytes: GB, limitBytes: 10 * GB },
      });
      const { router, user } = await renderGallery(PRODUCT_JEANS);

      await user.click(await folderView().findByRole('button', { name: /Загрузить артикул/ }));
      await user.upload(screen.getByLabelText('Папка с фото'), [fileAt('PK-012/a.jpg')]);
      await user.click(screen.getByRole('button', { name: 'Загрузить' }));

      expect(await screen.findByText('Ни одно фото не принято')).toBeInTheDocument();
      expect(galleryApi.deletePhotoSet).toHaveBeenCalledWith(created.id);
      // снова видна подкатегория — без удалённого артикула
      expect(await tree().findByText('PK-010')).toBeInTheDocument();
      expect(tree().queryByText('PK-012')).not.toBeInTheDocument();
      expect(paramsOf(router)).toMatchObject({ section: 'product', category: JEANS.id });
    });

    it('Должен не начинать загрузку, если фото не влезают в свободное место', async () => {
      vi.mocked(galleryApi.getPhotoSets).mockResolvedValue(
        listOf([], { usage: { usedBytes: 10 * GB - 1024, limitBytes: 10 * GB } }),
      );
      const { user } = await renderGallery(PRODUCT_JEANS);

      await user.click(await folderView().findByRole('button', { name: /Загрузить артикул/ }));
      await user.upload(screen.getByLabelText('Папка с фото'), [fileAt('PK-013/a.jpg', 2048)]);
      await user.click(screen.getByRole('button', { name: 'Загрузить' }));

      expect(
        await screen.findByText('Не хватает места: фото занимают 2 КБ, а свободно 1 КБ'),
      ).toBeInTheDocument();
      expect(galleryApi.createPhotoSet).not.toHaveBeenCalled();
    });

    it('Должен проверять наименование артикула ещё на фронте', async () => {
      const { user } = await renderGallery(PRODUCT_JEANS);

      await user.click(await folderView().findByRole('button', { name: /Загрузить артикул/ }));
      await user.upload(screen.getByLabelText('Папка с фото'), [fileAt('PK.010/a.jpg')]);
      await user.click(screen.getByRole('button', { name: 'Загрузить' }));

      expect(
        await screen.findByText(
          'Название — буквы, цифры, пробел, дефис и подчёркивание; в начале буква или цифра',
        ),
      ).toBeInTheDocument();
      expect(galleryApi.createPhotoSet).not.toHaveBeenCalled();
    });
  });

  describe('Фото артикула', () => {
    it('Загружает миниатюры сетки и просит оригинал при открытии фото', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg'), photo('2.jpg'), photo('3.jpg')]),
      );
      const { user } = await renderGallery(`/gallery?set=${article.id}`);

      for (const name of ['1.jpg', '2.jpg', '3.jpg'])
        expect(await folderView().findByRole('img', { name })).toHaveAttribute(
          'src',
          `blob:${name}-id`,
        );
      const originalPath = `photo-sets/${article.id}/photos/2.jpg-id`;
      expect(galleryApi.getFileBlob).toHaveBeenCalledWith(
        `${originalPath}?preview=1`,
        expect.any(AbortSignal),
      );
      expect(galleryApi.getFileBlob).not.toHaveBeenCalledWith(
        originalPath,
        expect.any(AbortSignal),
      );
      await user.click(folderView().getByRole('img', { name: '2.jpg' }));
      await waitFor(() =>
        expect(galleryApi.getFileBlob).toHaveBeenCalledWith(originalPath, expect.any(AbortSignal)),
      );
    });

    it('Должен выбирать фото галочкой и все сразу', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg'), photo('2.jpg')]),
      );
      const { user } = await renderGallery(`/gallery?set=${article.id}`);

      await user.click(await folderView().findByRole('checkbox', { name: 'Выбрать «2.jpg»' }));
      expect(folderView().getByText('Выбрано: 1')).toBeInTheDocument();

      await user.click(folderView().getByRole('checkbox', { name: 'Выбрать все' }));
      expect(folderView().getByText('Выбрано: 2')).toBeInTheDocument();

      await user.click(folderView().getByRole('checkbox', { name: 'Выбрать все' }));
      expect(folderView().queryByText(/Выбрано/)).not.toBeInTheDocument();
      expect(folderView().getByRole('button', { name: /Удалить/ })).toBeDisabled();
    });

    it('Должен удалять выбранные фото частями после подтверждения', async () => {
      const photos = Array.from({ length: 101 }, (_, index) => photo(`${index}.jpg`));
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(article, photos));
      vi.mocked(galleryApi.deletePhotos).mockImplementation(async (_, { photoIds }) => ({
        set: { ...article, photosCount: 101 - photoIds.length },
        usage: { usedBytes: GB / 2, limitBytes: 10 * GB },
      }));
      const { user } = await renderGallery(`/gallery?set=${article.id}`);

      await folderView().findByRole('img', { name: '0.jpg' });
      await user.click(folderView().getByRole('checkbox', { name: 'Выбрать все' }));
      await user.click(folderView().getByRole('button', { name: /Удалить/ }));
      expect(await screen.findByText('Удалить 101 фото?')).toBeInTheDocument();
      await confirmDelete(user);

      expect(await screen.findByText('Удалено фото: 101')).toBeInTheDocument();
      const calls = vi.mocked(galleryApi.deletePhotos).mock.calls;
      expect(calls.map(([setId, { photoIds }]) => [setId, photoIds.length])).toEqual([
        [article.id, 100],
        [article.id, 1],
      ]);
      expect(folderView().getByText('Пусто')).toBeInTheDocument();
    });

    it('Должен отправлять выбранные фото в выбранное поле сценария генерации', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg'), photo('2.jpg'), photo('3.jpg')]),
      );
      const { router, user } = await renderGallery(`/gallery?set=${article.id}`);

      await user.click(await folderView().findByRole('checkbox', { name: 'Выбрать «3.jpg»' }));
      await user.click(folderView().getByRole('checkbox', { name: 'Выбрать «1.jpg»' }));
      await user.click(screen.getByRole('button', { name: 'Отправить в генерацию' }));

      // два фото в базовое изображение не встанут
      expect(await screen.findByRole('radio', { name: 'Набор' })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Базовое изображение (до 1)' })).toBeDisabled();
      await user.click(screen.getByLabelText('Сценарий'));
      await user.click(await screen.findByTitle('Креативная воронка (Nano Banana 2)'));
      expect(await screen.findByRole('radio', { name: 'Изображения (до 2)' })).toBeChecked();
      await user.click(screen.getByRole('button', { name: 'Перейти' }));

      await waitFor(() => expect(router.state.location.pathname).toBe('/generations/nbp-funnel'));
      expect(getWorkflowDraft('nbp-funnel')).toMatchObject({
        image1: { id: '1.jpg-id', name: '1.jpg', setId: article.id },
        image2: { id: '3.jpg-id', name: '3.jpg', setId: article.id },
      });
    });

    it('Должен собирать фото из нескольких папок и показывать количество по подкатегориям', async () => {
      const otherArticle = photoSet('PK-020');
      const polo = photoSet('POLO-010', {
        categoryId: POLO.id,
        path: ['Исходные фото товара', 'Поло', 'POLO-010'],
      });
      const files = [photo('jeans-1.jpg'), photo('jeans-2.jpg'), photo('polo.jpg')];
      const sets = [article, otherArticle, polo];
      vi.mocked(galleryApi.getPhotoSets).mockResolvedValue(listOf(sets));
      vi.mocked(galleryApi.getPhotoSet).mockImplementation(async (id) => {
        const index = sets.findIndex((set) => set.id === id);
        return details(sets[index]!, [files[index]!]);
      });
      const { router, user } = await renderGallery(`/gallery?set=${article.id}`);
      const checkbox = (name: string) =>
        folderView().findByRole('checkbox', { name: `Выбрать «${name}»` });
      const summary = () => within(screen.getByRole('region', { name: 'Подборка для генерации' }));

      await user.click(await checkbox('jeans-1.jpg'));
      await act(() => router.navigate(`/gallery?set=${otherArticle.id}`));
      await user.click(await checkbox('jeans-2.jpg'));
      await act(() => router.navigate(`/gallery?set=${polo.id}`));
      await user.click(await checkbox('polo.jpg'));

      expect(summary().getByText('Джинсы: 2 фото')).toBeInTheDocument();
      expect(summary().getByText('Поло: 1 фото')).toBeInTheDocument();
      await act(() => router.navigate(`/gallery?set=${article.id}`));
      expect(await checkbox('jeans-1.jpg')).toBeChecked();
      await user.click(folderView().getByRole('checkbox', { name: 'Выбрать все' }));
      expect(summary().getByText('Джинсы: 1 фото')).toBeInTheDocument();
      expect(summary().getByText('Поло: 1 фото')).toBeInTheDocument();

      await act(() => router.navigate('/gallery'));
      await user.click(summary().getByRole('button', { name: 'Отправить в генерацию' }));
      await user.click(await screen.findByRole('button', { name: 'Перейти' }));

      await waitFor(() => expect(router.state.location.pathname).toBe('/generations/nbp-covers'));
      expect(getWorkflowDraft('nbp-covers')).toMatchObject({
        setId: otherArticle.id,
        sourcePhotoIds: [files[1]!.id, files[2]!.id],
      });
    });

    it('Должен разделять исходники и отправлять две независимые подборки в адаптив', async () => {
      const secondArticle = photoSet('PK-020');
      const secondFunnel = photoSet('Осень', { ...funnel, id: 'wb-autumn', name: 'Осень' });
      const sets = [article, secondArticle, funnel, secondFunnel];
      vi.mocked(generationsApi.getPhotoSets)
        .mockResolvedValueOnce(listOf(sets))
        .mockResolvedValueOnce(listOf(sets));
      const files = ['product-1.jpg', 'product-2.jpg', 'wb-1.jpg', 'wb-2.jpg'].map(photo);
      vi.mocked(galleryApi.getPhotoSets).mockResolvedValue(listOf(sets));
      vi.mocked(galleryApi.getPhotoSet).mockImplementation(async (id) => {
        const index = sets.findIndex((set) => set.id === id);
        return details(sets[index]!, [files[index]!]);
      });
      const { router, user } = await renderGallery(`/gallery?set=${article.id}`);
      const checkbox = (name: string) =>
        folderView().findByRole('checkbox', { name: `Выбрать «${name}»` });
      const summary = () => within(screen.getByRole('region', { name: 'Подборка для генерации' }));
      const send = async (slot: 'Набор 1' | 'Набор 2') => {
        await user.click(summary().getByRole('button', { name: 'Отправить в генерацию' }));
        await user.click(screen.getByLabelText('Сценарий'));
        await user.click(await screen.findByTitle('Адаптив воронки (GPT)'));
        expect(await screen.findByRole('radio', { name: slot })).toBeChecked();
        expect(
          screen.getByRole('radio', { name: slot === 'Набор 1' ? 'Набор 2' : 'Набор 1' }),
        ).toBeDisabled();
        await user.click(screen.getByRole('button', { name: 'Перейти' }));
        await screen.findByRole('heading', { name: 'Адаптив воронки' });
      };

      await user.click(await checkbox('product-1.jpg'));
      await act(() => router.navigate(`/gallery?set=${secondArticle.id}`));
      await user.click(await checkbox('product-2.jpg'));
      await send('Набор 2');
      await user.type(screen.getByLabelText('Промпт'), 'Текст адаптива');

      await act(() => router.navigate(`/gallery?set=${funnel.id}`));
      const wbPhoto = await checkbox('wb-1.jpg');
      await user.click(wbPhoto);
      expect(wbPhoto).not.toBeChecked();
      await user.click(folderView().getByRole('checkbox', { name: 'Выбрать все' }));
      expect(wbPhoto).not.toBeChecked();
      expect(await screen.findByText(/Нельзя смешивать фото из разных разделов/)).toBeVisible();
      expect(summary().getByText('Выбрано фото: 2')).toBeVisible();
      expect(summary().getByText('Выбрано фото: 0')).toBeVisible();

      await user.click(summary().getByRole('button', { name: 'Очистить подборку' }));
      await user.click(wbPhoto);
      await act(() => router.navigate(`/gallery?set=${secondFunnel.id}`));
      await user.click(await checkbox('wb-2.jpg'));
      await send('Набор 1');

      expect(await screen.findAllByText('Фото из разных папок: 2')).toHaveLength(2);
      expect(screen.getByLabelText('Промпт')).toHaveValue('Текст адаптива');
      expect(getWorkflowDraft('gpt-funnel-adaptive')).toMatchObject({
        firstSourcePhotoIds: [files[2]!.id, files[3]!.id],
        secondSourcePhotoIds: [files[0]!.id, files[1]!.id],
      });
      await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));
      await waitFor(() =>
        expect(generationsApi.startFunnelAdaptive).toHaveBeenCalledWith(
          'gpt-funnel-adaptive',
          expect.objectContaining({
            firstSourcePhotoIds: [files[2]!.id, files[3]!.id],
            secondSourcePhotoIds: [files[0]!.id, files[1]!.id],
            prompt: 'Текст адаптива',
          }),
        ),
      );
    });

    it('Должен принимать общий выбор из другой вкладки, сохраняя его при локальном выборе', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(article, [photo('1.jpg')]));
      const { user } = await renderGallery(`/gallery?set=${article.id}`);
      const checkbox = await folderView().findByRole('checkbox', { name: 'Выбрать «1.jpg»' });
      const key = 'ai-photo-studio:library-selection:v1:admin';
      const newValue = JSON.stringify([{ id: '2.jpg-id', name: '2.jpg', setId: article.id }]);

      act(() => {
        localStorage.setItem(key, newValue);
        window.dispatchEvent(
          new StorageEvent('storage', { key, newValue, storageArea: localStorage }),
        );
      });
      expect(screen.getByText('Джинсы: 1 фото')).toBeInTheDocument();
      await user.click(checkbox);
      expect(screen.getByText('Джинсы: 2 фото')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Очистить подборку' }));
      expect(
        screen.queryByRole('region', { name: 'Подборка для генерации' }),
      ).not.toBeInTheDocument();
      expect(localStorage.getItem(key)).toBeNull();
    });

    it('Должен добавлять фото в артикул и сразу показывать их', async () => {
      vi.mocked(galleryApi.getPhotoSet)
        .mockResolvedValueOnce(details(article, [photo('1.jpg')]))
        .mockResolvedValue(
          details({ ...article, photosCount: 3 }, [photo('1.jpg'), photo('2.jpg'), photo('3.jpg')]),
        );
      vi.mocked(galleryApi.uploadPhotos).mockResolvedValue({
        set: { ...article, photosCount: 3 },
        uploaded: [photo('2.jpg'), photo('3.jpg')],
        rejected: [{ name: '1.jpg', reason: 'В наборе уже есть файл с таким именем' }],
        usage: { usedBytes: GB, limitBytes: 10 * GB },
      });
      const { user } = await renderGallery(`/gallery?set=${article.id}`);

      await folderView().findByRole('img', { name: '1.jpg' });
      await user.upload(screen.getByLabelText('Фото для добавления'), [
        pickedFile('3.jpg'),
        pickedFile('1.jpg'),
        pickedFile('2.jpg'),
      ]);

      await waitFor(() => expect(galleryApi.uploadPhotos).toHaveBeenCalledOnce());
      const [setId, files] = vi.mocked(galleryApi.uploadPhotos).mock.calls[0]!;
      expect(setId).toBe(article.id);
      expect(files.map(({ name }) => name)).toEqual(['1.jpg', '2.jpg', '3.jpg']);
      expect(await screen.findByText('Добавлено в «PK-010»: 2 из 3 фото')).toBeInTheDocument();
      expect(screen.getByText(/1.jpg — В наборе уже есть файл с таким именем/)).toBeInTheDocument();
      expect(galleryApi.createPhotoSet).not.toHaveBeenCalled();
      expect(await folderView().findByRole('img', { name: '3.jpg' })).toBeInTheDocument();
    });

    it('Должен не начинать добавление, если папка переполнится', async () => {
      const full = photoSet('PK-010', { photosCount: 4999 });
      vi.mocked(galleryApi.getPhotoSets).mockResolvedValue(listOf([full]));
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(full, [photo('1.jpg')]));
      const { user } = await renderGallery(`/gallery?set=${full.id}`);

      await folderView().findByRole('img', { name: '1.jpg' });
      await user.upload(screen.getByLabelText('Фото для добавления'), [
        pickedFile('2.jpg'),
        pickedFile('3.jpg'),
      ]);

      expect(
        await screen.findByText(
          'В папке может быть не больше 5000 фото: сейчас 4999, добавляется 2',
        ),
      ).toBeInTheDocument();
      expect(galleryApi.uploadPhotos).not.toHaveBeenCalled();
    });

    it('Должен переименовывать артикул', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(article, [photo('1.jpg')]));
      vi.mocked(galleryApi.renamePhotoSet).mockResolvedValue({ ...article, name: 'PK-011' });
      const { user } = await renderGallery(`/gallery?set=${article.id}`);

      await folderView().findByRole('img', { name: '1.jpg' });
      await openMenuItem(user, 'Переименовать');
      const name = await screen.findByLabelText('Наименование артикула');
      expect(name).toHaveValue('PK-010');
      await user.clear(name);
      await user.type(name, 'PK-011');
      await user.click(screen.getByRole('button', { name: 'Сохранить' }));

      expect(galleryApi.renamePhotoSet).toHaveBeenCalledWith(article.id, { name: 'PK-011' });
      expect(
        await screen.findByText('PK-011', { selector: '.ant-breadcrumb *' }),
      ).toBeInTheDocument();
    });

    it('Должен удалять артикул после подтверждения и возвращать в подкатегорию', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(article, [photo('1.jpg')]));
      const { router, user } = await renderGallery(`/gallery?set=${article.id}`);

      await folderView().findByRole('img', { name: '1.jpg' });
      await openMenuItem(user, 'Удалить');
      expect(await screen.findByText('Удалить «PK-010»?', CONFIRM_TITLE)).toBeInTheDocument();
      await confirmDelete(user);

      expect(galleryApi.deletePhotoSet).toHaveBeenCalledWith(article.id);
      await waitFor(() =>
        expect(paramsOf(router)).toEqual({ section: 'product', category: JEANS.id }),
      );
      await waitFor(() => expect(tree().queryByText('PK-010')).not.toBeInTheDocument());
    });
  });

  describe('Результаты генераций', () => {
    it('Должен сразу открывать генерацию по адресу ?set=&run= — без отправки в генерацию', async () => {
      const run = resultRun('run-id');
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg')], [run]),
      );
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({ ...run, files: [photo('a.png')] });

      await renderGallery(`/gallery?set=${article.id}&run=${run.id}`);

      expect(await folderView().findByRole('img', { name: 'a.png' })).toHaveAttribute(
        'src',
        'blob:a.png-id',
      );
      expect(galleryApi.getFileBlob).toHaveBeenCalledWith(
        `photo-sets/${article.id}/runs/${run.id}/files/a.png-id?preview=1`,
        expect.any(AbortSignal),
      );
      expect(folderView().getByRole('combobox', { name: 'Генерация' })).toBeInTheDocument();
      expect(
        folderView().queryByRole('button', { name: /Отправить в генерацию/ }),
      ).not.toBeInTheDocument();
    });

    it('Должен скачивать четыре результата отдельными файлами, а пять архивом', async () => {
      const run = resultRun('run-id');
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg')], [run]),
      );
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({
        ...run,
        files: ['a.png', 'b.png', 'c.png', 'd.png', 'e.png'].map(photo),
      });
      vi.mocked(galleryApi.createRunArchiveTicket).mockResolvedValue({
        ticket: 'ticket-1',
        expiresAt: '2026-11-01T14:06:07.000Z',
      });
      const clicked: string[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        clicked.push(this.download || this.getAttribute('href')!);
      });

      try {
        const { user } = await renderGallery(`/gallery?set=${article.id}&run=${run.id}`);

        for (const name of ['a.png', 'b.png', 'c.png', 'd.png']) {
          await user.click(
            await folderView().findByRole('checkbox', { name: `Выбрать «${name}»` }),
          );
        }
        await user.click(folderView().getByRole('button', { name: /^download Скачать$/ }));

        await waitFor(() => expect(clicked).toEqual(['a.png', 'b.png', 'c.png', 'd.png']));
        expect(galleryApi.createRunArchiveTicket).not.toHaveBeenCalled();

        await user.click(folderView().getByRole('checkbox', { name: 'Выбрать «e.png»' }));
        await user.click(folderView().getByRole('button', { name: /^download Скачать$/ }));

        await waitFor(() =>
          expect(galleryApi.createRunArchiveTicket).toHaveBeenCalledWith(article.id, run.id, [
            'a.png-id',
            'b.png-id',
            'c.png-id',
            'd.png-id',
            'e.png-id',
          ]),
        );
        await waitFor(() =>
          expect(clicked.at(-1)).toBe(
            `/api/photo-sets/${article.id}/runs/${run.id}/archive?ticket=ticket-1`,
          ),
        );
      } finally {
        click.mockRestore();
      }
    });

    it('Должен переключаться между фото и результатами', async () => {
      const run = resultRun('run-id');
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg')], [run]),
      );
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({ ...run, files: [photo('a.png')] });
      const { user } = await renderGallery(`/gallery?set=${article.id}`);

      await folderView().findByRole('img', { name: '1.jpg' });
      // пока смотрят фото, архива результатов нет
      expect(folderView().queryByRole('button', { name: /Скачать ZIP/ })).not.toBeInTheDocument();
      await user.click(folderView().getByText('Результаты (1)'));

      expect(await folderView().findByRole('img', { name: 'a.png' })).toBeInTheDocument();
      expect(galleryApi.getResultRun).toHaveBeenCalledWith(article.id, run.id);
    });

    it('Должен скачивать результаты генерации одним ZIP силами браузера', async () => {
      const run = resultRun('run-id');
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg')], [run]),
      );
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({ ...run, files: [photo('a.png')] });
      vi.mocked(galleryApi.createRunArchiveTicket).mockResolvedValue({
        ticket: 'ticket-1',
        expiresAt: '2026-11-01T14:06:07.000Z',
      });
      // jsdom не скачивает: запоминаем ссылку, по которой браузер пошёл бы сам
      const clicked: HTMLAnchorElement[] = [];
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        clicked.push(this);
      });

      try {
        const { user } = await renderGallery(`/gallery?set=${article.id}&run=${run.id}`);
        await user.click(await folderView().findByRole('button', { name: /Скачать ZIP/ }));

        await waitFor(() => expect(clicked).toHaveLength(1));
        // без списка файлов — все результаты
        expect(galleryApi.createRunArchiveTicket).toHaveBeenCalledWith(
          article.id,
          run.id,
          undefined,
        );
        expect(clicked[0]!.getAttribute('href')).toBe(
          `/api/photo-sets/${article.id}/runs/${run.id}/archive?ticket=ticket-1`,
        );
        expect(clicked[0]!.hasAttribute('download')).toBe(true);
        // ссылка временная — в документе не остаётся
        expect(clicked[0]!.isConnected).toBe(false);
      } finally {
        click.mockRestore();
      }
    });

    it('Должен выгружать на Яндекс Диск выбранные результаты и генерацию целиком', async () => {
      const run = resultRun('run-id');
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg')], [run]),
      );
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({
        ...run,
        files: [photo('a.png'), photo('b.png')],
      });
      vi.mocked(diskApi.startDiskUpload).mockResolvedValue(diskUpload());
      const { user } = await renderGallery(`/gallery?set=${article.id}&run=${run.id}`);

      // выбранные — с панели выбора, рядом со «Скачать»
      await user.click(await folderView().findByRole('checkbox', { name: 'Выбрать «b.png»' }));
      const toolbar = within(folderView().getByRole('toolbar', { name: 'Выбранные фото' }));
      await user.click(toolbar.getByRole('button', { name: /Выгрузить на Яндекс Диск/ }));
      const selected = within(
        (await screen.findByText('Фото: 1')).closest<HTMLElement>('.ant-modal')!,
      );
      expect(selected.queryByRole('textbox')).not.toBeInTheDocument();
      await user.click(selected.getByRole('button', { name: 'Выгрузить' }));
      expect(diskApi.startDiskUpload).toHaveBeenLastCalledWith({
        setId: article.id,
        runId: run.id,
        fileIds: ['b.png-id'],
      });

      // вся генерация — рядом со «Скачать ZIP», без списка файлов
      const wholeRun = folderView()
        .getAllByRole('button', { name: /Выгрузить на Яндекс Диск/ })
        .find((button) => !button.closest('[role="toolbar"]'))!;
      // у пользователя одна выгрузка за раз: пока идёт первая, вторую не начать
      await waitFor(() => expect(wholeRun).toBeDisabled());
      act(() =>
        useDiskUploadsStore
          .getState()
          .sync([
            diskUpload({ status: 'done', uploaded: 1, finishedAt: '2026-11-19T10:05:00.000Z' }),
          ]),
      );
      await waitFor(() => expect(wholeRun).toBeEnabled());
      await user.click(wholeRun);
      // у этой кнопки своё окно — прежнее в jsdom ещё доигрывает анимацию закрытия
      const dialog = within(
        (await screen.findByText('Фото: 2')).closest<HTMLElement>('.ant-modal')!,
      );
      expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();
      await user.click(dialog.getByRole('button', { name: 'Выгрузить' }));
      expect(diskApi.startDiskUpload).toHaveBeenLastCalledWith({
        setId: article.id,
        runId: run.id,
        fileIds: undefined,
      });
    });

    it('Должен удалять генерацию её автору и возвращать к фото', async () => {
      const run = resultRun('run-id', true);
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg')], [run]),
      );
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({ ...run, files: [photo('a.png')] });
      const { user } = await renderGallery(`/gallery?set=${article.id}&run=${run.id}`);

      await folderView().findByRole('img', { name: 'a.png' });
      await user.click(folderView().getByRole('button', { name: /Удалить генерацию/ }));
      await confirmDelete(user);

      expect(galleryApi.deleteGeneration).toHaveBeenCalledWith(run.id);
      expect(await screen.findByText('Генерация удалена')).toBeInTheDocument();
      expect(await folderView().findByRole('img', { name: '1.jpg' })).toBeInTheDocument();
    });

    it('Должен прятать удаление чужой генерации и её результатов', async () => {
      useAuthStore
        .getState()
        .setSession(createSession({ id: 'maria-id', login: 'maria', isAdmin: false }));
      const run = resultRun('run-id');
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg')], [run]),
      );
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({ ...run, files: [photo('a.png')] });

      await renderGallery(`/gallery?set=${article.id}&run=${run.id}`);
      await folderView().findByRole('img', { name: 'a.png' });

      expect(
        folderView().queryByRole('button', { name: /Удалить генерацию/ }),
      ).not.toBeInTheDocument();
      expect(folderView().queryByRole('button', { name: /Удалить/ })).not.toBeInTheDocument();
      expect(folderView().getByRole('button', { name: /Скачать ZIP/ })).toBeInTheDocument();
    });

    it('Должен удалять выбранные результаты её автору — генерация остаётся открытой', async () => {
      const run = resultRun('run-id', true);
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg')], [run]),
      );
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({
        ...run,
        files: [photo('a.png'), photo('b.png')],
      });
      vi.mocked(galleryApi.deleteResultFile).mockResolvedValue({
        run: { ...run, filesCount: 1, totalBytes: 1024 },
        set: { ...article, runsCount: 1 },
        usage: { usedBytes: GB / 2, limitBytes: 10 * GB },
      });
      const { user } = await renderGallery(`/gallery?set=${article.id}&run=${run.id}`);

      await user.click(await folderView().findByRole('checkbox', { name: 'Выбрать «a.png»' }));
      await user.click(folderView().getByRole('button', { name: /Удалить$/ }));
      await confirmDelete(user);

      expect(galleryApi.deleteResultFile).toHaveBeenCalledWith(run.id, 'a.png-id');
      expect(await screen.findByText('Удалено результатов: 1')).toBeInTheDocument();
      await waitFor(() =>
        expect(folderView().queryByRole('img', { name: 'a.png' })).not.toBeInTheDocument(),
      );
      expect(folderView().getByRole('img', { name: 'b.png' })).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Место в хранилище: занято 512 МБ из 10 ГБ' }),
      ).toBeInTheDocument();
      // результаты не перезапрашиваются: удалённый убран на месте
      expect(galleryApi.getResultRun).toHaveBeenCalledOnce();
    });

    it('Должен возвращать к фото, когда удалён последний результат генерации', async () => {
      const run = resultRun('run-id', true);
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(article, [photo('1.jpg')], [run]),
      );
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({ ...run, files: [photo('a.png')] });
      vi.mocked(galleryApi.deleteResultFile).mockResolvedValue({
        run: { ...run, filesCount: 0, totalBytes: 0 },
        set: { ...article, runsCount: 0 },
        usage: { usedBytes: GB / 2, limitBytes: 10 * GB },
      });
      const { router, user } = await renderGallery(`/gallery?set=${article.id}&run=${run.id}`);

      await user.click(await folderView().findByRole('checkbox', { name: 'Выбрать «a.png»' }));
      await user.click(folderView().getByRole('button', { name: /Удалить$/ }));
      await confirmDelete(user);

      expect(await folderView().findByRole('img', { name: '1.jpg' })).toBeInTheDocument();
      expect(paramsOf(router)).toEqual({ section: 'product', category: JEANS.id, set: article.id });
      expect(folderView().queryByRole('button', { name: /Скачать ZIP/ })).not.toBeInTheDocument();
    });
  });
});
