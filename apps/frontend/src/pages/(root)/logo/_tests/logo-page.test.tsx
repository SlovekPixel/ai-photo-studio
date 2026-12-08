import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PhotoType } from 'types/gallery';
import type { LogoRunDetailsType, LogoRunType } from 'types/logo-overlay';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveBlob } from '~/helpers/saveBlob';
import { startDownload } from '~/helpers/startDownload';
import { useAuthStore } from '~/pages/(auth)/_store';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { createSession, renderApp } from '~/test-utils/renderApp';
import * as logoApi from '../_api';
import { prepareSvgLogo } from '../_helpers/prepareSvgLogo';
import { readLogoPhotoSize } from '../_helpers/readLogoPhotoSize';

// ссылки и пути файлов — настоящие, запросы — подменённые
vi.mock('../_api', async (importOriginal) => ({
  ...(await importOriginal<typeof logoApi>()),
  getLogoRuns: vi.fn(),
  createLogoRun: vi.fn(),
  createSvgRun: vi.fn(),
  getLogoRun: vi.fn(),
  addLogoPhotos: vi.fn(),
  deleteLogoFiles: vi.fn(),
  deleteLogoRun: vi.fn(),
  createLogoArchiveTicket: vi.fn(),
  getLogoFileBlob: vi.fn(),
  finishLogoRun: vi.fn(),
}));

vi.mock('../_helpers/prepareSvgLogo', () => ({ prepareSvgLogo: vi.fn() }));
vi.mock('../_helpers/readLogoPhotoSize', () => ({ readLogoPhotoSize: vi.fn() }));

vi.mock('~/helpers/startDownload', () => ({ startDownload: vi.fn() }));
vi.mock('~/helpers/saveBlob', () => ({ saveBlob: vi.fn() }));

// своя сверка шкалы в шапке не отвечает: её число приходит из ответов страницы
vi.mock('~/stores/storageUsageApi', () => ({
  getStorageUsage: vi.fn(() => new Promise(() => {})),
}));

vi.mock('~/stores/diskUploadsApi', () => ({
  getYandexDiskStatus: vi.fn(),
  startDiskUpload: vi.fn(),
  getDiskUploads: vi.fn(async () => ({ items: [] })),
}));

const GB = 1024 ** 3;
const USAGE = { usedBytes: GB, limitBytes: 40 * GB };

const logoRun = (overrides: Partial<LogoRunType> = {}): LogoRunType => ({
  id: 'run-id',
  name: 'maria_22.11.2026_1795000000',
  ownerLogin: 'maria',
  filesCount: 0,
  totalBytes: 0,
  createdAt: '2026-11-22T10:00:00.000Z',
  ...overrides,
});

const photo = (name: string): PhotoType => ({ id: `${name}-id`, name, size: 1024 });

const details = (run: LogoRunType, files: PhotoType[]): LogoRunDetailsType => ({
  ...run,
  filesCount: files.length,
  files,
});

const fileAt = (path: string) => {
  const file = new File(['photo'], path.split('/').at(-1)!, { type: 'image/jpeg' });
  Object.defineProperty(file, 'webkitRelativePath', { value: path });

  return file;
};

const renderLogo = async () => {
  const router = renderApp('/logo');
  await screen.findByRole('heading', { name: 'Добавление логотипа' }, { timeout: 5_000 });

  return { router, user: userEvent.setup() };
};

/** Строка запуска в «Результатах». */
const runItem = (name: string) => within(screen.getByRole('article', { name }));

/** Последняя кнопка «Удалить» — во всплывающем подтверждении, оно рисуется в конце страницы. */
const confirmDelete = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click((await screen.findAllByRole('button', { name: 'Удалить' })).at(-1)!);

/** jsdom картинки не грузит: размеры и load — вручную. */
const loadImage = (image: HTMLElement, width: number, height: number) => {
  Object.defineProperty(image, 'naturalWidth', { value: width, configurable: true });
  Object.defineProperty(image, 'naturalHeight', { value: height, configurable: true });
  fireEvent.load(image);
};

describe('Добавление логотипа', () => {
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
    localStorage.clear();
    useAuthStore
      .getState()
      .setSession(createSession({ id: 'maria-id', login: 'maria', isAdmin: false }));
    useStorageUsageStore.setState({ usage: null });
    vi.mocked(logoApi.getLogoRuns).mockReset().mockResolvedValue({ items: [] });
    vi.mocked(logoApi.createLogoRun).mockReset().mockResolvedValue(logoRun());
    vi.mocked(logoApi.createSvgRun)
      .mockReset()
      .mockResolvedValue(logoRun({ kind: 'svg' }));
    vi.mocked(prepareSvgLogo).mockReset();
    vi.mocked(readLogoPhotoSize).mockReset().mockResolvedValue({ width: 1800, height: 2400 });
    vi.mocked(logoApi.getLogoRun).mockReset().mockResolvedValue(details(logoRun(), []));
    vi.mocked(logoApi.addLogoPhotos).mockReset();
    vi.mocked(logoApi.deleteLogoFiles).mockReset().mockResolvedValue({ usage: USAGE });
    vi.mocked(logoApi.deleteLogoRun).mockReset().mockResolvedValue({ usage: USAGE });
    vi.mocked(logoApi.createLogoArchiveTicket)
      .mockReset()
      .mockResolvedValue({ ticket: 'ticket', expiresAt: '2026-11-22T10:01:00.000Z' });
    vi.mocked(logoApi.getLogoFileBlob)
      .mockReset()
      .mockImplementation(async (path) => new File(['x'], path.split('?')[0]!.split('/').at(-1)!));
    vi.mocked(startDownload).mockReset();
    vi.mocked(logoApi.finishLogoRun).mockReset().mockResolvedValue(undefined);
  });

  it('Должен раскрывать группу «Оформление изображений» по умолчанию', async () => {
    renderApp('/');
    const user = userEvent.setup();

    const menu = await screen.findByRole('button', { name: 'Открыть меню' });
    expect(
      screen.queryByRole('menuitem', { name: /Генерация изображений/ }),
    ).not.toBeInTheDocument();
    await user.click(menu);
    const sideMenu = within(screen.getByRole('complementary'));
    const group = sideMenu.getByRole('menuitem', { name: /Оформление изображений/ });
    expect(group).toHaveAttribute('aria-expanded', 'true');
    expect(sideMenu.getByRole('menuitem', { name: 'Добавление логотипа' })).toBeVisible();
    expect(sideMenu.getByRole('menuitem', { name: 'Добавление SVG' })).toBeVisible();

    await user.click(group);
    expect(group).toHaveAttribute('aria-expanded', 'false');
    await user.click(group);
    expect(group).toHaveAttribute('aria-expanded', 'true');
    await user.click(sideMenu.getByRole('menuitem', { name: 'Добавление логотипа' }));

    expect(await screen.findByRole('heading', { name: 'Добавление логотипа' })).toBeInTheDocument();
  });

  it('Должен масштабировать SVG в превью и сохранять запуск при переходе между режимами', async () => {
    const { user, router } = await renderLogo();
    const raster = new File(['png'], 'watermark.png', { type: 'image/png' });
    vi.mocked(prepareSvgLogo).mockResolvedValue({
      name: 'watermark.svg',
      raster,
      aspectRatio: 2,
      naturalHeight: 600,
    });
    let finishUpload!: (result: Awaited<ReturnType<typeof logoApi.addLogoPhotos>>) => void;
    const finished = new Promise<Awaited<ReturnType<typeof logoApi.addLogoPhotos>>>((resolve) => {
      finishUpload = resolve;
    });
    vi.mocked(logoApi.addLogoPhotos).mockReturnValue(finished);

    await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
    await user.click(screen.getByRole('menuitem', { name: /Добавление SVG/ }));
    expect(await screen.findByRole('heading', { name: 'Добавление SVG' })).toBeInTheDocument();
    await user.upload(await screen.findByLabelText('Файл SVG'), [
      new File(['<svg/>'], 'watermark.svg', { type: 'image/svg+xml' }),
    ]);
    const files = ['first.jpg', 'second.jpg'].map(
      (name) => new File(['photo'], name, { type: 'image/jpeg' }),
    );
    await user.upload(screen.getByLabelText('Фото для обработки'), files);
    loadImage(await screen.findByRole('img', { name: 'first.jpg' }), 2400, 2400);

    const overlay = await screen.findByRole('button', { name: 'Положение SVG на фото' });
    expect(overlay).toHaveStyle({ left: '45%', width: '50%', height: '25%' });
    overlay.focus();
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    expect(overlay).toHaveStyle({ left: '40%' });

    await user.click(screen.getByRole('button', { name: 'Следующее фото' }));
    loadImage(await screen.findByRole('img', { name: 'second.jpg' }), 3600, 2400);
    expect(screen.getByRole('button', { name: 'Положение SVG на фото' })).toHaveStyle({
      left: `${(160 / 300) * 100}%`,
      height: '25%',
    });

    await user.click(screen.getByRole('button', { name: 'Сгенерировать' }));
    await waitFor(() => expect(logoApi.addLogoPhotos).toHaveBeenCalled());
    expect(logoApi.createSvgRun).toHaveBeenCalledExactlyOnceWith({
      raster,
      placement: { x: 0.8, y: 0.1, height: 0.25 },
    });
    expect(logoApi.addLogoPhotos).toHaveBeenCalledExactlyOnceWith(
      'run-id',
      files,
      expect.any(AbortSignal),
    );

    await act(() => router.navigate('/logo'));
    expect(await screen.findByRole('heading', { name: 'Добавление логотипа' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Выбрать фото' })).toBeDisabled();
    expect(screen.getByText('Обработано 0 из 2 фото')).toBeInTheDocument();
    expect(vi.mocked(logoApi.addLogoPhotos).mock.calls[0]![2].aborted).toBe(false);

    finishUpload({
      run: logoRun({ kind: 'svg', filesCount: 2 }),
      processed: files.map(({ name }) => photo(name)),
      rejected: [],
      usage: USAGE,
    });
    expect(await screen.findByText('Готово: обработано 2 фото')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Выбрать фото' })).toBeEnabled();
  });

  it('Должен показывать фото целиком в небольшом превью, а логотип — там, где его положит бэкенд', async () => {
    const { user } = await renderLogo();
    expect(screen.getByText('Пример не загружен')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Стандартный логотип' }));
    loadImage(screen.getByRole('img', { name: 'Пример фото' }), 900, 1200);

    expect(await screen.findByText('Пример: 900×1200 px')).toBeInTheDocument();
    expect(screen.getByText('Пример фото установлен.')).toBeInTheDocument();
    // фото вписано в небольшую рамку без прокрутки, логотип — в тех же долях: 563 из 900, 24 из 1200…
    expect(screen.getByRole('img', { name: 'Пример фото' })).toHaveStyle({
      maxWidth: '100%',
      maxHeight: '360px',
    });
    expect(screen.getByRole('img', { name: 'Логотип' })).toHaveStyle({
      top: '2%',
      left: '62.5556%',
      width: '53.7778%',
      height: '34.5833%',
    });

    // своё фото — вместо дефолтного, логотип — от его высоты
    await user.upload(screen.getByLabelText('Пример фото для превью'), [
      new File(['x'], 'my.jpg', { type: 'image/jpeg' }),
    ]);
    expect(screen.getByRole('checkbox', { name: 'Стандартный логотип' })).not.toBeChecked();
    loadImage(screen.getByRole('img', { name: 'Пример фото' }), 1500, 2400);
    expect(await screen.findByText(/Фото 1500×2400 px слишком маленькое/)).toBeInTheDocument();

    await user.upload(screen.getByLabelText('Пример фото для превью'), [
      new File(['x'], 'valid.jpg', { type: 'image/jpeg' }),
    ]);
    loadImage(screen.getByRole('img', { name: 'Пример фото' }), 1800, 2400);
    expect(await screen.findByText('Пример фото установлен.')).toBeInTheDocument();
  });

  it('Должен обрабатывать папку частями, с ходом, и сразу раскрывать новый запуск', async () => {
    const run = logoRun();
    const files = Array.from({ length: 6 }, (_, index) => fileAt(`Осень/Вложенная/${index}.jpg`));
    vi.mocked(logoApi.addLogoPhotos)
      .mockResolvedValueOnce({
        run: logoRun({ filesCount: 5, totalBytes: 5120 }),
        processed: files.slice(0, 5).map(({ name }) => photo(name)),
        rejected: [],
        usage: USAGE,
      })
      .mockResolvedValueOnce({
        run: logoRun({ filesCount: 5, totalBytes: 5120 }),
        processed: [],
        rejected: [{ name: '5.jpg', reason: 'Не удалось наложить логотип' }],
        usage: USAGE,
      });
    vi.mocked(logoApi.getLogoRun).mockResolvedValue(
      details(
        run,
        files.slice(0, 5).map(({ name }) => photo(name)),
      ),
    );
    const { user } = await renderLogo();

    expect(screen.getByRole('button', { name: /Сгенерировать/ })).toBeDisabled();
    await user.upload(screen.getByLabelText('Папка с фото'), [...files, fileAt('Осень/notes.txt')]);
    expect(
      await screen.findByText('Выбрано фото: 6 (пропущено не-картинок: 1)'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

    expect(await screen.findByText('Готово: обработано 5 из 6 фото')).toBeInTheDocument();
    expect(screen.getByText(/5\.jpg — Не удалось наложить логотип/)).toBeInTheDocument();
    expect(
      vi.mocked(logoApi.addLogoPhotos).mock.calls.map(([id, batch]) => [id, batch.length]),
    ).toEqual([
      ['run-id', 5],
      ['run-id', 1],
    ]);
    expect(runItem(run.name).getByText(/5 фото/)).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: '0.jpg' })).toBeInTheDocument();
    // запуск закончен — можно начинать следующий
    expect(logoApi.finishLogoRun).toHaveBeenCalledWith('run-id');
    expect(useStorageUsageStore.getState().usage).toEqual(USAGE);
    // папку для нового запуска выбирают заново
    expect(screen.getByText('Фото не выбраны')).toBeInTheDocument();
  });

  it.each([1, 3])('Должен отправлять только выбранные фото (%i шт.)', async (count) => {
    const files = Array.from(
      { length: count },
      (_, index) => new File(['photo'], `selected-${index}.jpg`, { type: 'image/jpeg' }),
    );
    vi.mocked(logoApi.addLogoPhotos).mockResolvedValue({
      run: logoRun({ filesCount: count }),
      processed: files.map(({ name }) => photo(name)),
      rejected: [],
      usage: USAGE,
    });
    const { user } = await renderLogo();

    await user.upload(screen.getByLabelText('Папка с фото'), [fileAt('Осень/all.jpg')]);
    const input = screen.getByLabelText('Фото для обработки');
    const openPicker = vi.fn();
    input.addEventListener('click', openPicker);
    await user.click(screen.getByRole('button', { name: 'Выбрать фото' }));
    expect(openPicker).toHaveBeenCalledOnce();
    expect(input).not.toHaveAttribute('webkitdirectory');

    await user.upload(input, files);
    expect(await screen.findByText(`Выбрано фото: ${count}`)).toBeInTheDocument();
    expect(logoApi.addLogoPhotos).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

    expect(await screen.findByText(`Готово: обработано ${count} фото`)).toBeInTheDocument();
    expect(logoApi.addLogoPhotos).toHaveBeenCalledExactlyOnceWith(
      'run-id',
      files,
      expect.any(AbortSignal),
    );
  });

  it('Должен удалять пустой запуск, если ни одно фото не обработано', async () => {
    vi.mocked(logoApi.addLogoPhotos).mockResolvedValue({
      run: logoRun(),
      processed: [],
      rejected: [{ name: 'a.jpg', reason: 'Файл не похож на изображение PNG, JPEG или WebP' }],
      usage: USAGE,
    });
    const { user } = await renderLogo();

    await user.upload(screen.getByLabelText('Папка с фото'), [fileAt('Осень/a.jpg')]);
    await screen.findByText('Выбрано фото: 1');
    await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

    expect(await screen.findByText('Ни одно фото не обработано')).toBeInTheDocument();
    expect(logoApi.deleteLogoRun).toHaveBeenCalledWith('run-id');
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: /maria_/ })).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Результатов пока нет')).toBeInTheDocument();
  });

  it('Должен оставлять папку выбранной, если запуск не начался — например, уже идёт другой', async () => {
    vi.mocked(logoApi.createLogoRun).mockRejectedValue(new Error('409'));
    const { user } = await renderLogo();

    await user.upload(screen.getByLabelText('Папка с фото'), [fileAt('Осень/a.jpg')]);
    await screen.findByText('Выбрано фото: 1');
    await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));

    await waitFor(() => expect(logoApi.createLogoRun).toHaveBeenCalled());
    expect(logoApi.addLogoPhotos).not.toHaveBeenCalled();
    expect(screen.getByText('Выбрано фото: 1')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Сгенерировать/ })).toBeEnabled(),
    );
  });

  it('Должен останавливаться по «Отменить» и оставлять обработанное', async () => {
    vi.mocked(logoApi.addLogoPhotos)
      .mockResolvedValueOnce({
        run: logoRun({ filesCount: 5 }),
        processed: ['0', '1', '2', '3', '4'].map((name) => photo(`${name}.jpg`)),
        rejected: [],
        usage: USAGE,
      })
      .mockImplementationOnce(
        (_, __, signal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
          }),
      );
    const { user } = await renderLogo();

    await user.upload(
      screen.getByLabelText('Папка с фото'),
      Array.from({ length: 7 }, (_, index) => fileAt(`Осень/${index}.jpg`)),
    );
    await screen.findByText('Выбрано фото: 7');
    await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));
    expect(await screen.findByText('Обработано 5 из 7 фото')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Отменить/ }));

    expect(await screen.findByText('Отменено: 5 из 7 фото')).toBeInTheDocument();
    expect(
      screen.getByText('Обработанные фото — в «maria_22.11.2026_1795000000»'),
    ).toBeInTheDocument();
    expect(logoApi.deleteLogoRun).not.toHaveBeenCalled();
    // отменённый запуск освобождается сразу — следующий можно начать без ожидания
    expect(logoApi.finishLogoRun).toHaveBeenCalledWith('run-id');
  });

  it('Должен не пускать больше 200 фото за раз', async () => {
    const { user } = await renderLogo();

    await user.upload(
      screen.getByLabelText('Папка с фото'),
      Array.from({ length: 201 }, (_, index) => fileAt(`Осень/${index}.jpg`)),
    );

    expect(
      await screen.findByText('За раз — не больше 200 фото. Выбрано: 201'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Сгенерировать/ })).toBeDisabled();
  });

  it.each(['/logo', '/logo/svg'])('Должен сразу отклонять маленькое фото в %s', async (path) => {
    vi.mocked(readLogoPhotoSize).mockResolvedValue({ width: 1800, height: 2399 });
    renderApp(path);
    const user = userEvent.setup();
    await user.upload(await screen.findByLabelText('Фото для обработки'), fileAt('small.jpg'));

    expect(await screen.findByText('Нельзя загрузить фото: 1')).toBeVisible();
    expect(screen.getByText(/small\.jpg — Фото 1800×2399 px слишком маленькое/)).toBeVisible();
    expect(screen.getByRole('button', { name: /Сгенерировать/ })).toBeDisabled();
    expect(logoApi.addLogoPhotos).not.toHaveBeenCalled();
  });

  it('Должен отправлять только подходящие фото из смешанного выбора', async () => {
    const small = fileAt('small.jpg');
    const valid = fileAt('valid.jpg');
    vi.mocked(readLogoPhotoSize).mockImplementation(async (file) =>
      file === small ? { width: 1799, height: 2400 } : { width: 1800, height: 2400 },
    );
    vi.mocked(logoApi.addLogoPhotos).mockResolvedValue({
      run: logoRun({ filesCount: 1 }),
      processed: [photo(valid.name)],
      rejected: [],
      usage: USAGE,
    });
    const { user } = await renderLogo();
    await user.upload(screen.getByLabelText('Фото для обработки'), [small, valid]);
    expect(await screen.findByText('Нельзя загрузить фото: 1')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Сгенерировать/ }));
    await waitFor(() =>
      expect(logoApi.addLogoPhotos).toHaveBeenCalledExactlyOnceWith(
        'run-id',
        [valid],
        expect.any(AbortSignal),
      ),
    );
  });

  it('Должен скачивать запуск архивом и удалять его по кнопке', async () => {
    const run = logoRun({ filesCount: 2, totalBytes: 2048 });
    vi.mocked(logoApi.getLogoRuns).mockResolvedValue({ items: [run] });
    const { user } = await renderLogo();

    // строка-заголовок — тоже кнопка (раскрывает запуск) и содержит эту кнопку: нужна последняя, внутренняя
    const item = within(await screen.findByRole('article', { name: run.name }));
    await user.click((await item.findAllByRole('button', { name: /Скачать архив/ })).at(-1)!);
    expect(logoApi.createLogoArchiveTicket).toHaveBeenCalledWith(run.id, undefined);
    await waitFor(() =>
      expect(startDownload).toHaveBeenCalledWith('/api/logo-runs/run-id/archive?ticket=ticket'),
    );

    await user.click(runItem(run.name).getByRole('button', { name: `Удалить «${run.name}»` }));
    await confirmDelete(user);

    expect(logoApi.deleteLogoRun).toHaveBeenCalledWith(run.id);
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: /maria_/ })).not.toBeInTheDocument(),
    );
    expect(useStorageUsageStore.getState().usage).toEqual(USAGE);
  });

  it('Должен сразу раскрывать последний запуск плитками — выбрать, скачать и удалить выбранные', async () => {
    const run = logoRun({ filesCount: 2, totalBytes: 2048 });
    vi.mocked(logoApi.getLogoRuns).mockResolvedValue({ items: [run] });
    vi.mocked(logoApi.getLogoRun)
      .mockResolvedValueOnce(details(run, [photo('a.jpg'), photo('b.jpg')]))
      .mockResolvedValue(details(run, [photo('b.jpg')]));
    const { user } = await renderLogo();

    // раскрывать не нужно — последний запуск открыт сам
    expect(await screen.findByRole('img', { name: 'a.jpg' })).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Выбрать «a.jpg»' }));
    const toolbar = within(screen.getByRole('toolbar', { name: 'Выбранные фото' }));
    await user.click(toolbar.getByRole('button', { name: /Скачать/ }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'a.jpg'));
    expect(logoApi.createLogoArchiveTicket).not.toHaveBeenCalled();

    await user.click(toolbar.getByRole('button', { name: /Удалить/ }));
    await confirmDelete(user);

    expect(logoApi.deleteLogoFiles).toHaveBeenCalledWith(run.id, ['a.jpg-id']);
    await waitFor(() =>
      expect(screen.queryByRole('img', { name: 'a.jpg' })).not.toBeInTheDocument(),
    );
    expect(runItem(run.name).getByText(/1 фото/)).toBeInTheDocument();
  });

  it('Должен раскрывать по клику другой запуск, сворачивая прежний', async () => {
    const newest = logoRun({ id: 'new-id', name: 'maria_22.11.2026_2', filesCount: 1 });
    const older = logoRun({ id: 'old-id', name: 'maria_21.11.2026_1', filesCount: 1 });
    vi.mocked(logoApi.getLogoRuns).mockResolvedValue({ items: [newest, older] });
    vi.mocked(logoApi.getLogoRun).mockImplementation(async (id) =>
      id === newest.id ? details(newest, [photo('new.jpg')]) : details(older, [photo('old.jpg')]),
    );
    const { user } = await renderLogo();

    expect(await screen.findByRole('img', { name: 'new.jpg' })).toBeInTheDocument();

    await user.click(runItem(older.name).getByText(older.name));

    expect(await screen.findByRole('img', { name: 'old.jpg' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'new.jpg' })).not.toBeInTheDocument();

    // повторный клик сворачивает
    await user.click(runItem(older.name).getByText(older.name));
    await waitFor(() =>
      expect(screen.queryByRole('img', { name: 'old.jpg' })).not.toBeInTheDocument(),
    );
  });

  it('Должен показывать администратору, чей запуск', async () => {
    useAuthStore.getState().setSession(createSession());
    vi.mocked(logoApi.getLogoRuns).mockResolvedValue({ items: [logoRun()] });
    await renderLogo();

    const item = within(
      await screen.findByRole('article', { name: 'maria_22.11.2026_1795000000' }),
    );
    expect(item.getByText(/^maria · /)).toBeInTheDocument();
  });
});
