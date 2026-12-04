import { Readable } from 'node:stream';
import { NotFoundException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import type { PickResultFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-files.use-case';
import type { PickResultRunFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-run-files.use-case';
import type {
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';
import { RETRY_DELAYS_MS } from '~/modules/yandex-disk/application/constants/disk-upload-limits';
import { createDiskError } from '~/modules/yandex-disk/application/errors/yandex-disk-errors';
import { DiskUploadFilesService } from '~/modules/yandex-disk/application/services/disk-upload-files.service';
import { DiskUploadRunnerService } from '~/modules/yandex-disk/application/services/disk-upload-runner.service';
import { SqliteDiskUploadsRepositoryAdapter } from '~/modules/yandex-disk/infrastructure/adapters/sqlite-disk-uploads-repository.adapter';
import { InMemoryYandexDisk } from '~/modules/yandex-disk/specs/in-memory-yandex-disk';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const RUN: ResultRunRecordType = {
  id: 'run-id',
  name: 'maria_19.11.2026_1763551234',
  setId: 'set-id',
  folder: 'gpt-covers_2026-11-19_10-00-00',
  storagePrefix: 'upload/Осень/results/gpt-covers_2026-11-19_10-00-00',
  workflow: 'gpt-covers',
  ownerId: 'maria-id',
  ownerLogin: 'maria',
  createdAt: new Date(),
  filesCount: 3,
  totalBytes: 30,
};

const resultFile = (name: string): ResultFileRecordType => ({
  id: `${name}-id`,
  runId: RUN.id,
  name,
  storageKey: `${RUN.storagePrefix}/${name}`,
  mimeType: 'image/png',
  size: name.length,
  createdAt: new Date(),
});

const FOLDER = 'ai_photo_studio/Обложки';

describe('DiskUploadRunnerService', () => {
  const storage = mock<IFileStoragePort>();
  const pickFiles = mock<PickResultRunFilesUseCase>();
  const pickResultFiles = mock<PickResultFilesUseCase>();
  let database: SqliteDatabase;
  let uploads: SqliteDiskUploadsRepositoryAdapter;
  let disk: InMemoryYandexDisk;
  let runner: DiskUploadRunnerService;

  /** Результаты генерации; содержимое файла — его путь. */
  const givenFiles = (...names: string[]) => {
    const files = names.map(resultFile);
    pickFiles.execute.mockResolvedValue({ run: RUN, files, missingIds: [] });

    return files;
  };

  /** Выгрузка в очереди; у пользователя идущая одна — где их несколько, у каждой свой владелец. */
  const createUpload = async (total: number, login = 'maria') => {
    const created = await uploads.create({
      ownerId: `${login}-id`,
      ownerLogin: login,
      setId: RUN.setId,
      runId: RUN.id,
      fileIds: null,
      folder: 'Обложки',
      total,
    });
    if (created === 'owner-busy') throw new Error(`У ${login} уже есть идущая выгрузка`);

    return created;
  };

  const runUpload = async (total: number) => {
    const { id } = await createUpload(total);
    runner.enqueue(id);
    await runner.waitFor(id);

    return (await uploads.findById(id))!;
  };

  beforeEach(() => {
    mockReset(storage);
    mockReset(pickFiles);
    storage.read.mockImplementation(async (key) =>
      Readable.from([Buffer.from(key.slice(RUN.storagePrefix.length + 1))]),
    );
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
    uploads = new SqliteDiskUploadsRepositoryAdapter(database);
    disk = new InMemoryYandexDisk();
    runner = new DiskUploadRunnerService(
      uploads,
      disk,
      storage,
      new DiskUploadFilesService(pickFiles, pickResultFiles),
    );
  });

  afterEach(async () => {
    await runner.onModuleDestroy();
    database.onModuleDestroy();
    vi.useRealTimers();
  });

  it('Раскладывает 120 результатов смешанного набора по исходным папкам и читает каждую папку один раз', async () => {
    const date = '04-12-2026';
    const articles = ['PK-001', 'SNK-001'];
    const paths = articles.map((article) => `${date}/${article}`);
    const files = Array.from({ length: 120 }, (_, i) => ({
      ...resultFile(`исходник-${i}/фото.png`),
      sourceFolder: 'Исходный контент для WB/Поло/Воронки/Шаблоны',
      adaptiveSourceFolder: `Исходные фото товара/Джинсы/${articles[i % articles.length]}`,
    }));
    pickFiles.execute.mockResolvedValue({
      run: { ...RUN, workflow: 'gpt-funnel-adaptive' },
      files,
      missingIds: [],
    });
    const listNames = vi.spyOn(disk, 'listNames');
    for (const path of paths)
      disk.files.set(`ai_photo_studio/${path}/фото.png`, Buffer.from('прежний'));
    const upload = await uploads.create({
      ownerId: 'maria',
      ownerLogin: 'maria',
      setId: RUN.setId,
      runId: RUN.id,
      fileIds: files.map((f) => f.id),
      bySource: true,
      layoutDate: date,
      folder: date,
      total: files.length,
    });
    if (upload === 'owner-busy') throw new Error('Выгрузка не создана');
    runner.enqueue(upload.id);
    await runner.waitFor(upload.id);
    expect(await uploads.findById(upload.id)).toMatchObject({
      status: 'done',
      uploaded: 120,
      failed: 0,
    });
    expect(listNames).toHaveBeenCalledTimes(2);
    for (const path of paths) {
      expect(disk.files.get(`ai_photo_studio/${path}/фото.png`)?.toString()).toBe('прежний');
      expect(disk.files.has(`ai_photo_studio/${path}/фото (60).png`)).toBe(true);
    }
  });

  it.each([
    ['nbp-funnel', 'Креативная воронка'],
    ['seedvr2-upscale', 'Апскейл'],
  ] as const)('Сохраняет %s в папку инструмента и даты выгрузки', async (workflow, tool) => {
    const file = resultFile('a.png');
    pickFiles.execute.mockResolvedValue({
      run: { ...RUN, workflow },
      files: [file],
      missingIds: [],
    });
    const service = new DiskUploadFilesService(pickFiles, pickResultFiles);
    const picked = await service.pick({
      setId: RUN.setId,
      runId: RUN.id,
      fileIds: null,
      layoutDate: '04-12-2026',
    });
    expect(picked.files[0]?.folder).toBe(`${tool}/04-12-2026`);
  });

  it('Должен выгружать результаты с путями как в папке генерации', async () => {
    givenFiles('a.png', 'IMG_01/IMG_02_00001_.png', 'IMG_01/IMG_03_00001_.png');

    const upload = await runUpload(3);

    expect(upload).toMatchObject({
      status: 'done',
      uploaded: 3,
      failed: 0,
      error: null,
      finishedAt: expect.any(Date),
    });
    expect([...disk.files.keys()].sort()).toEqual([
      `${FOLDER}/IMG_01/IMG_02_00001_.png`,
      `${FOLDER}/IMG_01/IMG_03_00001_.png`,
      `${FOLDER}/a.png`,
    ]);
    expect(disk.files.get(`${FOLDER}/a.png`)?.toString()).toBe('a.png');
    expect(pickFiles.execute).toHaveBeenCalledWith(RUN.setId, RUN.id, null);
  });

  it('Должен выгружать выбранные результаты разных генераций в одну папку', async () => {
    pickResultFiles.execute.mockResolvedValue({
      runs: [
        { run: RUN, setName: 'Осень', files: [resultFile('a.png')] },
        {
          run: { ...RUN, id: 'other-run' },
          setName: 'Лето',
          files: [{ ...resultFile('a.png'), id: 'other-a', runId: 'other-run' }],
        },
      ],
      missingIds: [],
    });
    const created = await uploads.create({
      ownerId: 'maria-id',
      ownerLogin: 'maria',
      setId: null,
      runId: null,
      fileIds: ['a.png-id', 'other-a'],
      folder: 'Обложки',
      total: 2,
    });
    if (created === 'owner-busy') throw new Error('занято');

    runner.enqueue(created.id);
    await runner.waitFor(created.id);

    expect(await uploads.findById(created.id)).toMatchObject({ status: 'done', uploaded: 2 });
    expect([...disk.files.keys()].sort()).toEqual([`${FOLDER}/a (1).png`, `${FOLDER}/a.png`]);
    expect(pickResultFiles.execute).toHaveBeenCalledWith(['a.png-id', 'other-a']);
    expect(pickFiles.execute).not.toHaveBeenCalled();
  });

  it('Должен класть повтор рядом с номером, ничего не перезаписывая', async () => {
    givenFiles('a.png', 'b.png');
    disk.folders.add('ai_photo_studio').add(FOLDER);
    disk.files.set(`${FOLDER}/A.png`, Buffer.from('прежний'));
    disk.files.set(`${FOLDER}/a (1).png`, Buffer.from('прежний'));
    // b.png заняли, пока шла выгрузка, — другая выгрузка в ту же папку
    disk.failUpload = (path) => {
      if (path === `${FOLDER}/b.png`) disk.files.set(path, Buffer.from('чужой'));

      return null;
    };

    const upload = await runUpload(2);

    expect(upload).toMatchObject({ status: 'done', uploaded: 2 });
    expect(disk.files.get(`${FOLDER}/A.png`)?.toString()).toBe('прежний');
    expect(disk.files.get(`${FOLDER}/a (2).png`)?.toString()).toBe('a.png');
    expect(disk.files.get(`${FOLDER}/b.png`)?.toString()).toBe('чужой');
    expect(disk.files.get(`${FOLDER}/b (1).png`)?.toString()).toBe('b.png');
  });

  it('Должен отмечать невыгруженное с причиной и выгружать остальное', async () => {
    pickFiles.execute.mockResolvedValue({
      run: RUN,
      files: ['a.png', 'b.png', 'c.png'].map(resultFile),
      missingIds: ['gone-1', 'gone-2'],
    });
    storage.read.mockImplementation(async (key) =>
      key.endsWith('b.png') ? null : Readable.from([Buffer.from('x')]),
    );
    disk.failUpload = (path) =>
      path.endsWith('c.png') ? createDiskError('file-too-large', 'HTTP 413') : null;

    const upload = await runUpload(5);

    expect(upload).toMatchObject({ status: 'done', uploaded: 1, failed: 4 });
    expect(upload.failures).toHaveLength(3);
    expect(upload.failures).toEqual(
      expect.arrayContaining([
        { name: '', message: 'Результаты удалили до выгрузки: 2 шт.' },
        { name: 'b.png', message: 'Файл пропал из хранилища' },
        { name: 'c.png', message: 'Файл больше, чем принимает Яндекс Диск' },
      ]),
    );
  });

  it('Должен выгружать по одной на весь сайт: следующая ждёт своей очереди', async () => {
    givenFiles('a.png');
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    // первая выгрузка застревает на чтении файла, пока её не отпустят
    storage.read.mockImplementationOnce(async () => {
      await held;

      return Readable.from([Buffer.from('a')]);
    });
    const first = await createUpload(1, 'maria');
    const second = await createUpload(1, 'ivan');

    runner.enqueue(first.id);
    runner.enqueue(second.id);
    await vi.waitFor(async () =>
      expect((await uploads.findById(first.id))?.status).toBe('running'),
    );
    expect((await uploads.findById(second.id))?.status).toBe('queued');

    release();
    await runner.waitFor(second.id);

    expect(await uploads.findById(first.id)).toMatchObject({ status: 'done', uploaded: 1 });
    expect(await uploads.findById(second.id)).toMatchObject({ status: 'done', uploaded: 1 });
  });

  it('Должен повторять сбой, который проходит сам', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    givenFiles('a.png');
    disk.failUpload = (_, attempt) => (attempt === 1 ? createDiskError('unavailable') : null);
    const { id } = await createUpload(1);

    runner.enqueue(id);
    const finished = runner.waitFor(id);
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]!);
    await finished;

    expect(await uploads.findById(id)).toMatchObject({ status: 'done', uploaded: 1 });
    expect(disk.uploadAttempts.get(`${FOLDER}/a.png`)).toBe(2);
  });

  it('Должен прерывать выгрузку после ошибки, с которой упадут и остальные фото', async () => {
    givenFiles('a.png', 'b.png', 'c.png', 'd.png', 'e.png', 'f.png');
    disk.failUpload = (path) =>
      path.endsWith('a.png') ? createDiskError('storage-full', 'HTTP 507') : null;

    const upload = await runUpload(6);

    expect(upload).toMatchObject({
      status: 'failed',
      error: {
        message: 'На Яндекс Диске закончилось место',
        details: expect.stringContaining('HTTP 507'),
      },
    });
    // начатые дорабатывают, новые не начинаются
    expect(disk.uploadAttempts.has(`${FOLDER}/f.png`)).toBe(false);
    expect(upload.uploaded + upload.failed).toBeLessThan(6);
  });

  it('Должен прерывать выгрузку, если генерацию удалили, пока она ждала очереди', async () => {
    pickFiles.execute.mockRejectedValue(new NotFoundException('Генерация не найдена в наборе'));

    const upload = await runUpload(2);

    expect(upload).toMatchObject({
      status: 'failed',
      uploaded: 0,
      error: { message: 'Генерация не найдена в наборе' },
    });
  });

  it('Должен при старте закрывать прерванные рестартом и продолжать очередь', async () => {
    givenFiles('a.png');
    const interrupted = await createUpload(1, 'maria');
    await uploads.start(interrupted.id);
    const queued = await createUpload(1, 'ivan');

    await runner.onModuleInit();
    await runner.waitFor(queued.id);

    expect(await uploads.findById(interrupted.id)).toMatchObject({
      status: 'failed',
      error: { message: 'Выгрузка прервана перезапуском сервера' },
      finishedAt: expect.any(Date),
    });
    expect(await uploads.findById(queued.id)).toMatchObject({ status: 'done', uploaded: 1 });
  });
});
