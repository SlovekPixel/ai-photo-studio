import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
import type {
  PhotoSetDetailsType,
  PhotoSetType,
  PhotosUploadResultType,
  PhotoType,
  ResultRunType,
} from 'types/gallery';
import type { GenerationJobType } from 'types/generations';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '~/pages/(auth)/_store';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import * as storageUsageApi from '~/stores/storageUsageApi';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as galleryApi from '../_api';

vi.mock('../_api', () => ({
  getPhotoSets: vi.fn(),
  getPhotoSet: vi.fn(),
  createPhotoSet: vi.fn(),
  deletePhotoSet: vi.fn(),
  uploadPhotos: vi.fn(),
  getFileBlob: vi.fn(),
  getResultRun: vi.fn(),
  createRunArchiveTicket: vi.fn(),
  deletePhoto: vi.fn(),
  copyPhotos: vi.fn(),
  deleteGeneration: vi.fn(),
  deleteResultFile: vi.fn(),
  renamePhotoSet: vi.fn(),
  startResultEdit: vi.fn(),
  getGenerationJob: vi.fn(),
}));

// своя сверка шкалы в шапке не отвечает: её число приходит из ответов галереи
vi.mock('~/stores/storageUsageApi', () => ({
  getStorageUsage: vi.fn(() => new Promise(() => {})),
}));

const GB = 1024 ** 3;

const photoSet = (name: string, overrides: Partial<PhotoSetType> = {}): PhotoSetType => ({
  id: `${name}-id`,
  name,
  ownerLogin: 'maria',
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

const resultRun = (id: string, folder: string, canDelete = false): ResultRunType => ({
  id,
  folder,
  workflow: 'gpt-covers',
  ownerLogin: 'ivan',
  canDelete,
  filesCount: 2,
  totalBytes: 2048,
  createdAt: '2026-11-01T14:05:07.000Z',
});

/** Файл, выбранный через <input webkitdirectory>. */
const fileAt = (path: string, size?: number) => {
  const file = new File(['photo'], path.split('/').at(-1)!, { type: 'image/jpeg' });
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size });

  return file;
};

const autumn = photoSet('Осень');
const winter = photoSet('Зима', { ownerLogin: 'ivan', canManage: false });

const renderGallery = async () => {
  renderApp('/gallery');
  await screen.findByRole('heading', { name: 'Галерея' });

  return userEvent.setup();
};

const chooseFolder = async (user: ReturnType<typeof userEvent.setup>, files: File[]) =>
  user.upload(screen.getByLabelText('Папка с фото'), files);

const openSet = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole('combobox', { name: 'Набор фото' }));
  await user.click(await screen.findByTitle(name));
};

describe('Галерея', () => {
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
    vi.mocked(galleryApi.getPhotoSets)
      .mockReset()
      .mockResolvedValue({
        items: [autumn, winter],
        usage: { usedBytes: GB, limitBytes: 10 * GB },
        storageConfigured: true,
      });
    vi.mocked(galleryApi.getPhotoSet).mockReset();
    vi.mocked(galleryApi.createPhotoSet).mockReset();
    vi.mocked(galleryApi.deletePhotoSet).mockReset().mockResolvedValue(undefined);
    vi.mocked(galleryApi.uploadPhotos).mockReset();
    vi.mocked(galleryApi.getResultRun).mockReset();
    vi.mocked(galleryApi.createRunArchiveTicket).mockReset();
    vi.mocked(galleryApi.deletePhoto).mockReset();
    vi.mocked(galleryApi.copyPhotos).mockReset();
    vi.mocked(galleryApi.deleteGeneration).mockReset().mockResolvedValue(undefined);
    vi.mocked(galleryApi.deleteResultFile).mockReset();
    vi.mocked(galleryApi.renamePhotoSet).mockReset();
    vi.mocked(galleryApi.startResultEdit).mockReset();
    vi.mocked(galleryApi.getGenerationJob).mockReset();
    // имя blob'а — последний кусок пути: по нему тест видит, какой файл показан
    vi.mocked(galleryApi.getFileBlob)
      .mockReset()
      .mockImplementation(async (path) => new File(['x'], path.split('/').at(-1)!));
    localStorage.clear();
    useStorageUsageStore.setState({ usage: null });
    useAuthStore
      .getState()
      .setSession(createSession({ id: 'maria-id', login: 'maria', isAdmin: false }));
  });

  it('Должен открываться из бургер-меню у обычного пользователя', async () => {
    const router = renderApp('/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Открыть меню' }));
    await user.click(
      within(screen.getByRole('complementary')).getByRole('menuitem', { name: /Галерея/ }),
    );

    expect(await screen.findByRole('heading', { name: 'Галерея' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/gallery');
  });

  it('Должен показывать, сколько места занято', async () => {
    await renderGallery();

    expect(await screen.findByText('Занято 1 ГБ из 10 ГБ на все наборы')).toBeInTheDocument();
  });

  it('Должен объяснять, что S3 не настроен, и не давать загружать', async () => {
    vi.mocked(galleryApi.getPhotoSets).mockResolvedValue({
      items: [autumn],
      usage: { usedBytes: 0, limitBytes: 10 * GB },
      storageConfigured: false,
    });
    await renderGallery();

    expect(await screen.findByText('Хранилище S3 не настроено')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Загрузить/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Выбрать папку/ })).toBeDisabled();
  });

  describe('Новый набор', () => {
    it('Должен разбирать папку, подставлять её имя и загружать только фото из неё', async () => {
      const created = photoSet('Осень 2026', { photosCount: 0, totalBytes: 0 });
      vi.mocked(galleryApi.createPhotoSet).mockResolvedValue(created);
      vi.mocked(galleryApi.uploadPhotos).mockImplementation(async (_, files) => ({
        set: { ...created, photosCount: files.length },
        uploaded: files.map(({ name }) => photo(name)),
        rejected: [],
        usage: { usedBytes: GB + 10, limitBytes: PHOTO_STORAGE_LIMIT_BYTES },
      }));
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(created, [photo('a.png'), photo('b.jpg')]),
      );
      const user = await renderGallery();

      await chooseFolder(user, [
        fileAt('Осень 2026/b.jpg'),
        fileAt('Осень 2026/a.png'),
        fileAt('Осень 2026/notes.txt'),
        fileAt('Осень 2026/sub/c.jpg'),
      ]);

      expect(screen.getByText(/Осень 2026: 2 фото/)).toBeInTheDocument();
      expect(screen.getByText(/notes.txt — не PNG, JPEG или WebP/)).toBeInTheDocument();
      expect(
        screen.getByText('Вложенные папки не загружаются: пропущено файлов — 1'),
      ).toBeInTheDocument();
      expect(screen.getByLabelText('Название набора')).toHaveValue('Осень 2026');

      await user.click(screen.getByRole('button', { name: /Загрузить/ }));

      expect(galleryApi.createPhotoSet).toHaveBeenCalledWith({ name: 'Осень 2026' });
      await waitFor(() => expect(galleryApi.uploadPhotos).toHaveBeenCalledTimes(1));
      expect(vi.mocked(galleryApi.uploadPhotos).mock.calls[0]![1].map(({ name }) => name)).toEqual([
        'a.png',
        'b.jpg',
      ]);
      expect(await screen.findByText('Набор «Осень 2026» загружен: 2 фото')).toBeInTheDocument();
      // загруженный набор сразу открыт в просмотре
      expect(await screen.findByRole('img', { name: 'a.png' })).toHaveAttribute(
        'src',
        'blob:a.png-id',
      );
      expect(screen.getByLabelText('Название набора')).toHaveValue('');
    });

    it('Должен перечислять файлы, которые не принял бэкенд', async () => {
      const created = photoSet('Весна', { photosCount: 0 });
      vi.mocked(galleryApi.createPhotoSet).mockResolvedValue(created);
      vi.mocked(galleryApi.uploadPhotos).mockResolvedValue({
        set: created,
        uploaded: [photo('a.jpg')],
        rejected: [{ name: 'b.jpg', reason: 'Файл не похож на изображение PNG, JPEG или WebP' }],
        usage: { usedBytes: GB, limitBytes: 10 * GB },
      } satisfies PhotosUploadResultType);
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(created, [photo('a.jpg')]));
      const user = await renderGallery();

      await chooseFolder(user, [fileAt('Весна/a.jpg'), fileAt('Весна/b.jpg')]);
      await user.click(screen.getByRole('button', { name: /Загрузить/ }));

      expect(await screen.findByText('Набор «Весна» загружен: 1 из 2 фото')).toBeInTheDocument();
      expect(
        screen.getByText(/b.jpg — Файл не похож на изображение PNG, JPEG или WebP/),
      ).toBeInTheDocument();
    });

    it('Должен удалять пустой набор, если бэкенд не принял ни одного фото', async () => {
      const created = photoSet('Пусто', { photosCount: 0 });
      vi.mocked(galleryApi.createPhotoSet).mockResolvedValue(created);
      vi.mocked(galleryApi.uploadPhotos).mockResolvedValue({
        set: created,
        uploaded: [],
        rejected: [{ name: 'a.jpg', reason: 'Файл не похож на изображение PNG, JPEG или WebP' }],
        usage: { usedBytes: GB, limitBytes: 10 * GB },
      });
      const user = await renderGallery();

      await chooseFolder(user, [fileAt('Пусто/a.jpg')]);
      await user.click(screen.getByRole('button', { name: /Загрузить/ }));

      expect(await screen.findByText('Ни одно фото не принято')).toBeInTheDocument();
      expect(galleryApi.deletePhotoSet).toHaveBeenCalledWith(created.id);
      expect(screen.getByText('Набор не создан')).toBeInTheDocument();
    });

    it('Должен не начинать загрузку, если фото не влезают в свободное место', async () => {
      vi.mocked(galleryApi.getPhotoSets).mockResolvedValue({
        items: [],
        usage: { usedBytes: 10 * GB - 1024, limitBytes: 10 * GB },
        storageConfigured: true,
      });
      const user = await renderGallery();
      await screen.findByText(/Занято 10 ГБ из 10 ГБ/);

      await chooseFolder(user, [fileAt('Лето/a.jpg', 2048)]);
      await user.click(screen.getByRole('button', { name: /Загрузить/ }));

      expect(
        await screen.findByText('Не хватает места: фото занимают 2 КБ, а свободно 1 КБ'),
      ).toBeInTheDocument();
      expect(galleryApi.createPhotoSet).not.toHaveBeenCalled();
    });

    it('Должен проверять название ещё на фронте', async () => {
      const user = await renderGallery();

      await chooseFolder(user, [fileAt('my.photos/a.jpg')]);
      await user.click(screen.getByRole('button', { name: /Загрузить/ }));

      expect(
        await screen.findByText(
          'Название — буквы, цифры, пробел, дефис и подчёркивание; в начале буква или цифра',
        ),
      ).toBeInTheDocument();
      expect(galleryApi.createPhotoSet).not.toHaveBeenCalled();
    });

    it('Должен требовать папку, в которой есть фото', async () => {
      const user = await renderGallery();

      await chooseFolder(user, [fileAt('Документы/notes.txt')]);
      await user.click(screen.getByRole('button', { name: /Загрузить/ }));

      expect(await screen.findByText('В папке нет фото PNG, JPEG или WebP')).toBeInTheDocument();
      expect(galleryApi.createPhotoSet).not.toHaveBeenCalled();
    });
  });

  describe('Просмотр', () => {
    it('Должен листать фото набора кнопками и стрелками клавиатуры', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(winter, [photo('1.jpg'), photo('2.jpg'), photo('3.jpg')]),
      );
      const user = await renderGallery();

      await openSet(user, 'Зима');

      expect(galleryApi.getPhotoSet).toHaveBeenCalledWith(winter.id);
      expect(await screen.findByRole('img', { name: '1.jpg' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Предыдущее фото' })).toBeDisabled();

      await user.click(screen.getByRole('button', { name: 'Следующее фото' }));
      expect(await screen.findByRole('img', { name: '2.jpg' })).toBeInTheDocument();

      await user.keyboard('{ArrowRight}');
      expect(await screen.findByRole('img', { name: '3.jpg' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Следующее фото' })).toBeDisabled();

      await user.keyboard('{ArrowLeft}');
      expect(await screen.findByRole('img', { name: '2.jpg' })).toBeInTheDocument();
    });

    it('Должен прятать удаление чужого набора', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(winter, [photo('1.jpg')]));
      const user = await renderGallery();

      await openSet(user, 'Зима');
      await screen.findByRole('img', { name: '1.jpg' });

      expect(screen.queryByRole('button', { name: /Удалить набор/ })).not.toBeInTheDocument();
      // подпись под выбором — с датой, в отличие от пункта списка
      expect(screen.getByText('2 фото · 2 КБ · ivan · 30.10.2026')).toBeInTheDocument();
    });

    it('Должен удалять свой набор после подтверждения', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(autumn, [photo('1.jpg')]));
      const user = await renderGallery();

      await openSet(user, 'Осень');
      await user.click(await screen.findByRole('button', { name: /Удалить набор/ }));
      await user.click((await screen.findAllByRole('button', { name: 'Удалить' })).at(-1)!);

      expect(galleryApi.deletePhotoSet).toHaveBeenCalledWith(autumn.id);
      expect(await screen.findByText('Выберите набор, чтобы листать его фото')).toBeInTheDocument();
    });

    it('Должен листать результаты генераций набора и открывать их по ссылке из хода генерации', async () => {
      const older = resultRun('run-old-id', 'gpt-covers_2026-10-31_10-00-00');
      const newer = resultRun('run-new-id', 'gpt-covers_2026-11-01_14-05-07');
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(winter, [photo('1.jpg')], [newer, older]),
      );
      vi.mocked(galleryApi.getResultRun).mockImplementation(async (_, runId) => ({
        ...(runId === newer.id ? newer : older),
        files: [
          runId === newer.id ? { id: 'r1-id', name: 'new/r1.png', size: 1024 } : photo('old.png'),
        ],
      }));
      const user = await renderGallery();

      await openSet(user, 'Зима');
      await screen.findByRole('img', { name: '1.jpg' });
      await user.click(screen.getByText('Результаты (2)'));

      expect(galleryApi.getResultRun).toHaveBeenCalledWith(winter.id, newer.id);
      expect(await screen.findByRole('img', { name: 'new/r1.png' })).toHaveAttribute(
        'src',
        'blob:r1-id',
      );
      expect(galleryApi.getFileBlob).toHaveBeenCalledWith(
        `photo-sets/${winter.id}/runs/${newer.id}/files/r1-id`,
        expect.any(AbortSignal),
      );
    });

    it('Должен сразу открывать генерацию по адресу ?set=&run=', async () => {
      const run = resultRun('run-id', 'nbp-covers_2026-11-01_14-05-07');
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(winter, [photo('1.jpg')], [run]));
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({
        ...run,
        files: [photo('a_00001_.png')],
      });

      renderApp(`/gallery?set=${winter.id}&run=${run.id}`);

      expect(await screen.findByRole('img', { name: 'a_00001_.png' })).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Генерация' })).toBeInTheDocument();
    });

    it('Должен скачивать результаты генерации одним ZIP силами браузера', async () => {
      const run = resultRun('run-id', 'nbp-covers_2026-11-01_14-05-07');
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(winter, [photo('1.jpg')], [run]));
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
      const user = userEvent.setup();

      try {
        renderApp(`/gallery?set=${winter.id}&run=${run.id}`);
        await user.click(await screen.findByRole('button', { name: /Скачать ZIP/ }));

        await waitFor(() => expect(clicked).toHaveLength(1));
        expect(galleryApi.createRunArchiveTicket).toHaveBeenCalledWith(winter.id, run.id);
        expect(clicked[0]!.getAttribute('href')).toBe(
          `/api/photo-sets/${winter.id}/runs/${run.id}/archive?ticket=ticket-1`,
        );
        expect(clicked[0]!.hasAttribute('download')).toBe(true);
        // ссылка временная — в документе не остаётся
        expect(clicked[0]!.isConnected).toBe(false);
      } finally {
        click.mockRestore();
      }
    });

    it('Должен прятать скачивание архива, пока листают фото набора', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(winter, [photo('1.jpg')], [resultRun('run-id', 'gpt-covers_2026-11-01_14-05-07')]),
      );
      const user = await renderGallery();

      await openSet(user, 'Зима');
      await screen.findByRole('img', { name: '1.jpg' });

      expect(screen.queryByRole('button', { name: /Скачать ZIP/ })).not.toBeInTheDocument();
    });

    it('Должен удалять фото своего набора после подтверждения и показывать следующее', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(autumn, [photo('1.jpg'), photo('2.jpg')]),
      );
      vi.mocked(galleryApi.deletePhoto).mockResolvedValue({
        set: { ...autumn, photosCount: 1, totalBytes: 1024 },
        usage: { usedBytes: GB / 2, limitBytes: 10 * GB },
      });
      const user = await renderGallery();

      await openSet(user, 'Осень');
      await screen.findByRole('img', { name: '1.jpg' });
      await user.click(screen.getByRole('button', { name: /Удалить фото/ }));
      expect(await screen.findByText('Удалить «1.jpg»?')).toBeInTheDocument();
      await user.click((await screen.findAllByRole('button', { name: 'Удалить' })).at(-1)!);

      expect(galleryApi.deletePhoto).toHaveBeenCalledWith(autumn.id, '1.jpg-id');
      expect(await screen.findByRole('img', { name: '2.jpg' })).toBeInTheDocument();
      expect(await screen.findByText('Фото «1.jpg» удалено')).toBeInTheDocument();
      // шкала в шапке видит освободившееся место сразу, без своего запроса
      expect(
        screen.getByRole('link', { name: 'Место в хранилище: занято 512 МБ из 10 ГБ' }),
      ).toBeInTheDocument();
      expect(storageUsageApi.getStorageUsage).toHaveBeenCalledOnce();
      // список не перезапрашивается: фото убрано на месте
      expect(galleryApi.getPhotoSet).toHaveBeenCalledOnce();
    });

    it('Должен прятать удаление фото в чужом наборе, но давать отбирать из него', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(winter, [photo('1.jpg')]));
      const user = await renderGallery();

      await openSet(user, 'Зима');
      await screen.findByRole('img', { name: '1.jpg' });

      expect(screen.queryByRole('button', { name: /Удалить фото/ })).not.toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Отобрать' })).toBeInTheDocument();
    });

    it('Должен собирать новый набор из отобранных флажком и пробелом фото', async () => {
      const photos = [photo('1.jpg'), photo('2.jpg'), photo('3.jpg')];
      const best = photoSet('Лучшее', { ownerLogin: 'maria', photosCount: 0, totalBytes: 0 });
      vi.mocked(galleryApi.getPhotoSet).mockImplementation(async (id) =>
        id === winter.id ? details(winter, photos) : details(best, photos.slice(0, 2)),
      );
      vi.mocked(galleryApi.createPhotoSet).mockResolvedValue(best);
      vi.mocked(galleryApi.copyPhotos).mockImplementation(async (_, { photoIds }) => ({
        set: { ...best, photosCount: photoIds.length },
        uploaded: photos.filter(({ id }) => photoIds.includes(id)),
        rejected: [],
        usage: { usedBytes: GB, limitBytes: 10 * GB },
      }));
      const user = await renderGallery();

      // отбирать можно и из чужого набора
      await openSet(user, 'Зима');
      await screen.findByRole('img', { name: '1.jpg' });
      await user.click(screen.getByRole('checkbox', { name: 'Отобрать' }));
      (document.activeElement as HTMLElement).blur();
      await user.keyboard('{ArrowRight}');
      await screen.findByRole('img', { name: '2.jpg' });
      await user.keyboard(' ');
      await user.keyboard('{ArrowRight}');
      await screen.findByRole('img', { name: '3.jpg' });

      expect(screen.getByText('Отобрано 2 из 3 фото · 2 КБ')).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Отобрать' })).not.toBeChecked();

      await user.click(screen.getByRole('button', { name: /Новый набор из отобранных/ }));
      const name = await screen.findByLabelText('Название набора', {
        selector: '#photo-selection-set_name',
      });
      expect(name).toHaveValue('Зима отбор');
      await user.clear(name);
      await user.type(name, 'Лучшее');
      await user.click(screen.getByRole('button', { name: 'Создать' }));

      await waitFor(() =>
        expect(galleryApi.createPhotoSet).toHaveBeenCalledWith({ name: 'Лучшее' }),
      );
      expect(galleryApi.copyPhotos).toHaveBeenCalledWith(
        best.id,
        { sourceSetId: winter.id, photoIds: ['1.jpg-id', '2.jpg-id'] },
        expect.any(AbortSignal),
      );
      expect(await screen.findByText('Набор «Лучшее» собран: 2 фото')).toBeInTheDocument();
      // открывается новый набор
      await waitFor(() => expect(galleryApi.getPhotoSet).toHaveBeenCalledWith(best.id));
    });

    it('Должен удалять генерацию её автору и возвращать к фото набора', async () => {
      const run = resultRun('run-id', 'gpt-covers_2026-11-01_14-05-07', true);
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(winter, [photo('1.jpg')], [run]));
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({ ...run, files: [photo('a.png')] });
      const user = userEvent.setup();

      renderApp(`/gallery?set=${winter.id}&run=${run.id}`);
      await screen.findByRole('img', { name: 'a.png' });
      await user.click(screen.getByRole('button', { name: /Удалить генерацию/ }));
      await user.click((await screen.findAllByRole('button', { name: 'Удалить' })).at(-1)!);

      expect(galleryApi.deleteGeneration).toHaveBeenCalledWith(run.id);
      expect(await screen.findByText('Генерация удалена')).toBeInTheDocument();
      expect(await screen.findByRole('img', { name: '1.jpg' })).toBeInTheDocument();
    });

    it('Должен прятать удаление чужой генерации и её результатов', async () => {
      const run = resultRun('run-id', 'gpt-covers_2026-11-01_14-05-07');
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(winter, [photo('1.jpg')], [run]));
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({ ...run, files: [photo('a.png')] });

      renderApp(`/gallery?set=${winter.id}&run=${run.id}`);
      await screen.findByRole('img', { name: 'a.png' });

      expect(screen.queryByRole('button', { name: /Удалить генерацию/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Удалить фото/ })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Скачать ZIP/ })).toBeInTheDocument();
    });

    it('Должен удалять один результат генерации её автору и показывать следующий', async () => {
      // набор Ивана, но генерацию запускала Мария — её результаты ей и удалять
      const run = resultRun('run-id', 'gpt-covers_2026-11-01_14-05-07', true);
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(winter, [photo('1.jpg')], [run]));
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({
        ...run,
        files: [photo('a.png'), photo('b.png')],
      });
      vi.mocked(galleryApi.deleteResultFile).mockResolvedValue({
        run: { ...run, filesCount: 1, totalBytes: 1024 },
        set: { ...winter, runsCount: 1 },
        usage: { usedBytes: GB / 2, limitBytes: 10 * GB },
      });
      const user = userEvent.setup();

      renderApp(`/gallery?set=${winter.id}&run=${run.id}`);
      await screen.findByRole('img', { name: 'a.png' });
      await user.click(screen.getByRole('button', { name: /Удалить фото/ }));
      expect(await screen.findByText('Удалить «a.png»?')).toBeInTheDocument();
      await user.click((await screen.findAllByRole('button', { name: 'Удалить' })).at(-1)!);

      expect(galleryApi.deleteResultFile).toHaveBeenCalledWith(run.id, 'a.png-id');
      expect(await screen.findByRole('img', { name: 'b.png' })).toBeInTheDocument();
      expect(await screen.findByText('Результат «a.png» удалён')).toBeInTheDocument();
      // генерация остаётся открытой: ZIP скачается уже без удалённого
      expect(screen.getByRole('button', { name: /Скачать ZIP/ })).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: 'Место в хранилище: занято 512 МБ из 10 ГБ' }),
      ).toBeInTheDocument();
      // результаты не перезапрашиваются: удалённый убран на месте
      expect(galleryApi.getResultRun).toHaveBeenCalledOnce();
    });

    it('Должен возвращать к фото набора, когда удалён последний результат генерации', async () => {
      const run = resultRun('run-id', 'gpt-covers_2026-11-01_14-05-07', true);
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(winter, [photo('1.jpg')], [run]));
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({ ...run, files: [photo('a.png')] });
      vi.mocked(galleryApi.deleteResultFile).mockResolvedValue({
        run: { ...run, filesCount: 0, totalBytes: 0 },
        set: { ...winter, runsCount: 0 },
        usage: { usedBytes: GB / 2, limitBytes: 10 * GB },
      });
      const user = userEvent.setup();

      renderApp(`/gallery?set=${winter.id}&run=${run.id}`);
      await screen.findByRole('img', { name: 'a.png' });
      await user.click(screen.getByRole('button', { name: /Удалить фото/ }));
      await user.click((await screen.findAllByRole('button', { name: 'Удалить' })).at(-1)!);

      expect(await screen.findByRole('img', { name: '1.jpg' })).toBeInTheDocument();
      expect(screen.getByText('Результаты (0)')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Скачать ZIP/ })).not.toBeInTheDocument();
    });

    it('Должен показывать пустой набор', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(autumn, []));
      const user = await renderGallery();

      await openSet(user, 'Осень');

      expect(await screen.findByText('В наборе нет фото')).toBeInTheDocument();
    });
  });

  describe('Свой набор: название и новые фото', () => {
    /** Файл, выбранный обычным выбором файлов, без пути папки. */
    const pickedFile = (name: string) => new File(['photo'], name, { type: 'image/jpeg' });

    it('Должен переименовывать свой набор и сразу показывать новое название', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(autumn, [photo('1.jpg')]));
      vi.mocked(galleryApi.renamePhotoSet).mockResolvedValue({ ...autumn, name: 'Осень 2026' });
      const user = await renderGallery();

      await openSet(user, 'Осень');
      await user.click(await screen.findByRole('button', { name: /Переименовать/ }));
      expect(await screen.findByText('Переименовать набор «Осень»')).toBeInTheDocument();
      const input = await screen.findByLabelText('Новое название', {
        selector: '#rename-photo-set_name',
      });
      expect(input).toHaveValue('Осень');
      await user.clear(input);
      await user.type(input, 'Осень 2026');
      await user.click(screen.getByRole('button', { name: 'Сохранить' }));

      expect(galleryApi.renamePhotoSet).toHaveBeenCalledWith(autumn.id, { name: 'Осень 2026' });
      expect(
        await screen.findByText('Набор «Осень» переименован в «Осень 2026»'),
      ).toBeInTheDocument();
      expect(screen.getByTitle('Осень 2026')).toBeInTheDocument();
    });

    it('Должен прятать переименование и добавление фото в чужом наборе', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(winter, [photo('1.jpg')]));
      const user = await renderGallery();

      await openSet(user, 'Зима');
      await screen.findByRole('img', { name: '1.jpg' });

      expect(screen.queryByRole('button', { name: /Переименовать/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Добавить фото/ })).not.toBeInTheDocument();
    });

    it('Должен добавлять фото в свой набор, не создавая нового, и сразу давать их листать', async () => {
      vi.mocked(galleryApi.getPhotoSet)
        .mockResolvedValueOnce(details(autumn, [photo('1.jpg')]))
        .mockResolvedValue(
          details({ ...autumn, photosCount: 3 }, [photo('1.jpg'), photo('2.jpg'), photo('3.jpg')]),
        );
      vi.mocked(galleryApi.uploadPhotos).mockResolvedValue({
        set: { ...autumn, photosCount: 3 },
        uploaded: [photo('2.jpg'), photo('3.jpg')],
        rejected: [{ name: '1.jpg', reason: 'В наборе уже есть файл с таким именем' }],
        usage: { usedBytes: GB, limitBytes: 10 * GB },
      });
      const user = await renderGallery();

      await openSet(user, 'Осень');
      await screen.findByRole('img', { name: '1.jpg' });
      await user.upload(screen.getByLabelText('Фото для добавления в набор'), [
        pickedFile('3.jpg'),
        pickedFile('1.jpg'),
        pickedFile('2.jpg'),
      ]);

      await waitFor(() => expect(galleryApi.uploadPhotos).toHaveBeenCalledOnce());
      const [setId, files] = vi.mocked(galleryApi.uploadPhotos).mock.calls[0]!;
      expect(setId).toBe(autumn.id);
      expect(files.map(({ name }) => name)).toEqual(['1.jpg', '2.jpg', '3.jpg']);
      expect(await screen.findByText('Добавлено в «Осень»: 2 из 3 фото')).toBeInTheDocument();
      expect(screen.getByText(/1.jpg — В наборе уже есть файл с таким именем/)).toBeInTheDocument();
      expect(galleryApi.createPhotoSet).not.toHaveBeenCalled();
      expect(galleryApi.deletePhotoSet).not.toHaveBeenCalled();
      // набор дочитан — новые фото листаются
      await waitFor(() => expect(galleryApi.getPhotoSet).toHaveBeenCalledTimes(2));
      expect(await screen.findByText('Фото (3)')).toBeInTheDocument();
    });

    it('Должен не начинать добавление, если набор переполнится', async () => {
      const full = photoSet('Осень', { photosCount: 4999 });
      vi.mocked(galleryApi.getPhotoSets).mockResolvedValue({
        items: [full],
        usage: { usedBytes: GB, limitBytes: 10 * GB },
        storageConfigured: true,
      });
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(full, [photo('1.jpg')]));
      const user = await renderGallery();

      await openSet(user, 'Осень');
      await user.upload(screen.getByLabelText('Фото для добавления в набор'), [
        pickedFile('2.jpg'),
        pickedFile('3.jpg'),
      ]);

      expect(
        await screen.findByText(
          'В наборе может быть не больше 5000 фото: сейчас 4999, добавляется 2',
        ),
      ).toBeInTheDocument();
      expect(galleryApi.uploadPhotos).not.toHaveBeenCalled();
    });
  });

  describe('Точечная правка результата', () => {
    const run = resultRun('run-id', 'gpt-covers_2026-11-01_14-05-07', true);
    const edited: PhotoType = { id: 'edit-id', name: 'a_edit1.png', size: 1024 };

    const editJob = (overrides: Partial<GenerationJobType> = {}): GenerationJobType => ({
      id: 'edit-job-id',
      workflow: 'gpt-edit',
      status: 'queued',
      queuePosition: 1,
      ownerLogin: 'maria',
      results: { setId: winter.id, setName: 'Зима', runId: run.id, folder: run.folder },
      createdAt: '2026-11-02T10:00:00.000Z',
      startedAt: null,
      finishedAt: null,
      error: null,
      counts: { total: 1, pending: 1, active: 0, done: 0, failed: 0, skipped: 0 },
      prompt: 'убери надпись',
      width: null,
      canManage: true,
      inputs: [],
      items: [
        {
          label: 'a.png',
          status: 'pending',
          error: null,
          prompt: null,
          sources: [
            {
              kind: 'result',
              setId: winter.id,
              setName: 'Зима',
              runId: run.id,
              fileId: 'a.png-id',
              name: 'a.png',
            },
          ],
          result: { name: 'a_edit1.png', fileId: null, deleted: false },
        },
      ],
      ...overrides,
    });

    beforeEach(() => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(details(winter, [photo('1.jpg')], [run]));
    });

    it('Должен отправлять результат на правку и класть готовую правку в ту же генерацию', async () => {
      vi.mocked(galleryApi.getResultRun)
        .mockResolvedValueOnce({ ...run, files: [photo('a.png')] })
        .mockResolvedValue({ ...run, filesCount: 3, files: [photo('a.png'), edited] });
      vi.mocked(galleryApi.startResultEdit).mockResolvedValue(editJob());
      const done = editJob({ status: 'completed', queuePosition: null });
      done.items[0] = {
        ...done.items[0]!,
        status: 'done',
        result: { name: 'a_edit1.png', fileId: edited.id, deleted: false },
      };
      vi.mocked(galleryApi.getGenerationJob).mockResolvedValue(done);
      const user = userEvent.setup();

      renderApp(`/gallery?set=${winter.id}&run=${run.id}`);
      await screen.findByRole('img', { name: 'a.png' });
      await user.click(screen.getByRole('button', { name: /Править/ }));
      expect(await screen.findByText('Правка «a.png»')).toBeInTheDocument();
      const prompt = await screen.findByLabelText('Что поменять', {
        selector: '#result-edit_prompt',
      });
      // генерацию делал GPT — им же и правим по умолчанию
      expect(screen.getByText('размер — как у исходного')).toBeInTheDocument();
      await user.type(prompt, 'убери надпись');
      await user.click(screen.getByRole('button', { name: 'Отправить на правку' }));

      expect(galleryApi.startResultEdit).toHaveBeenCalledWith('gpt-edit', {
        runId: run.id,
        fileId: 'a.png-id',
        prompt: 'убери надпись',
      });
      expect(await screen.findByText('Правка готова: «a_edit1.png»')).toBeInTheDocument();
      expect(galleryApi.getGenerationJob).toHaveBeenCalledWith('edit-job-id');
      // результаты генерации перечитаны — правка рядом с исходным
      await waitFor(() => expect(galleryApi.getResultRun).toHaveBeenCalledTimes(2));
      await user.click(screen.getByRole('button', { name: 'Показать' }));
      expect(await screen.findByRole('img', { name: 'a_edit1.png' })).toHaveAttribute(
        'src',
        'blob:edit-id',
      );
    });

    it('Должен прятать правку в генерации, которую запускал другой', async () => {
      vi.mocked(galleryApi.getPhotoSet).mockResolvedValue(
        details(winter, [photo('1.jpg')], [{ ...run, canDelete: false }]),
      );
      vi.mocked(galleryApi.getResultRun).mockResolvedValue({
        ...run,
        canDelete: false,
        files: [photo('a.png')],
      });

      renderApp(`/gallery?set=${winter.id}&run=${run.id}`);
      await screen.findByRole('img', { name: 'a.png' });

      expect(screen.queryByRole('button', { name: /Править/ })).not.toBeInTheDocument();
    });
  });
});
