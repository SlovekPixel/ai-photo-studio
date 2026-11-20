import { HttpStatus } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type { PickResultFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-files.use-case';
import type { PickResultRunFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-run-files.use-case';
import type {
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';
import { createDiskError } from '~/modules/yandex-disk/application/errors/yandex-disk-errors';
import type { DiskUploadRunnerService } from '~/modules/yandex-disk/application/services/disk-upload-runner.service';
import { DiskUploadFilesService } from '~/modules/yandex-disk/application/services/disk-upload-files.service';
import { StartDiskUploadUseCase } from '~/modules/yandex-disk/application/use-cases/start-disk-upload.use-case';
import { SqliteDiskUploadsRepositoryAdapter } from '~/modules/yandex-disk/infrastructure/adapters/sqlite-disk-uploads-repository.adapter';
import { InMemoryYandexDisk } from '~/modules/yandex-disk/specs/in-memory-yandex-disk';
import type { ErrorWithDetails } from '~/shared/errors/error-with-details';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const MARIA: AuthUserType = { id: 'maria-id', login: 'maria', isAdmin: false };
const SET_ID = '7d0a5c63-0a49-4a4c-9a77-3a1f9f6b5a10';
const RUN_ID = '2b6f2a5e-5d3c-4b8e-8f1a-9c0d7e6b5a42';

const RUN = { id: RUN_ID, setId: SET_ID, filesCount: 2 } as ResultRunRecordType;
const file = (id: string) => ({ id, name: `${id}.png` }) as ResultFileRecordType;

const caught = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error as ErrorWithDetails,
  );

describe('StartDiskUploadUseCase', () => {
  const pickFiles = mock<PickResultRunFilesUseCase>();
  const pickResultFiles = mock<PickResultFilesUseCase>();
  const runner = mock<DiskUploadRunnerService>();
  let database: SqliteDatabase;
  let uploads: SqliteDiskUploadsRepositoryAdapter;
  let disk: InMemoryYandexDisk;
  let startUpload: StartDiskUploadUseCase;

  beforeEach(() => {
    mockReset(pickFiles);
    mockReset(runner);
    pickFiles.execute.mockResolvedValue({
      run: RUN,
      files: [file('a'), file('b')],
      missingIds: [],
    });
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
    uploads = new SqliteDiskUploadsRepositoryAdapter(database);
    disk = new InMemoryYandexDisk();
    startUpload = new StartDiskUploadUseCase(
      disk,
      uploads,
      new DiskUploadFilesService(pickFiles, pickResultFiles),
      runner,
    );
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('Должен создать папку сразу, а фото поставить в очередь', async () => {
    const upload = await startUpload.execute(MARIA, {
      setId: SET_ID,
      runId: RUN_ID,
      fileIds: ['a', 'b', 'a'],
      folder: 'Обложки поло',
    });

    expect(upload).toMatchObject({
      folder: 'Обложки поло',
      path: 'ai_photo_studio/Обложки поло',
      url: expect.stringMatching(/^https:\/\/disk\.yandex\.ru\/client\/disk\/ai_photo_studio\//),
      status: 'queued',
      total: 2,
      uploaded: 0,
    });
    expect([...disk.folders]).toEqual(['ai_photo_studio', 'ai_photo_studio/Обложки поло']);
    // повторы выбора не в счёт
    expect(pickFiles.execute).toHaveBeenCalledWith(SET_ID, RUN_ID, ['a', 'b']);
    expect(runner.enqueue).toHaveBeenCalledWith(upload.id);
    expect(await uploads.findById(upload.id)).toMatchObject({
      ownerLogin: 'maria',
      fileIds: ['a', 'b'],
    });
  });

  it('Должен не начинать вторую выгрузку, пока идёт первая', async () => {
    const start = () =>
      startUpload.execute(MARIA, { setId: SET_ID, runId: RUN_ID, folder: 'Вторая' });
    const first = await startUpload.execute(MARIA, {
      setId: SET_ID,
      runId: RUN_ID,
      folder: 'Первая',
    });
    runner.enqueue.mockClear();

    const error = await caught(start());

    expect(error?.getStatus()).toBe(HttpStatus.CONFLICT);
    expect(error?.message).toBe('У вас уже идёт выгрузка на Яндекс Диск');
    expect(error?.details).toBe('Дождитесь её окончания — ход виден в уведомлении в углу экрана');
    // папку на Диске зря не создаёт
    expect(disk.folders.has('ai_photo_studio/Вторая')).toBe(false);
    expect(runner.enqueue).not.toHaveBeenCalled();

    // у другого пользователя — своя
    await expect(
      startUpload.execute(
        { id: 'ivan-id', login: 'ivan', isAdmin: false },
        { setId: SET_ID, runId: RUN_ID, folder: 'Ивана' },
      ),
    ).resolves.toMatchObject({ status: 'queued' });

    // закончилась — можно следующую
    await uploads.finish(first.id, { status: 'done', error: null, finishedAt: new Date() });
    await expect(start()).resolves.toMatchObject({ folder: 'Вторая', status: 'queued' });
  });

  it('Должен из двух одновременных запросов пропускать один', async () => {
    // оба запроса прошли раннюю проверку — решает запись выгрузки
    uploads.hasActive = async () => false;
    const start = (folder: string) =>
      startUpload.execute(MARIA, { setId: SET_ID, runId: RUN_ID, folder });

    const results = await Promise.allSettled([start('Первая'), start('Вторая')]);

    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(runner.enqueue).toHaveBeenCalledOnce();
  });

  it('Должен выгружать выбранные результаты разных генераций — без набора и генерации', async () => {
    mockReset(pickResultFiles);
    pickResultFiles.execute.mockResolvedValue({
      runs: [
        { run: RUN, setName: 'Осень', files: [file('a')] },
        { run: { ...RUN, id: 'other-run' }, setName: 'Лето', files: [file('b')] },
      ],
      missingIds: [],
    });

    const upload = await startUpload.execute(MARIA, { fileIds: ['a', 'b'], folder: 'Лента' });

    expect(upload).toMatchObject({ total: 2, status: 'queued' });
    expect(await uploads.findById(upload.id)).toMatchObject({
      setId: null,
      runId: null,
      fileIds: ['a', 'b'],
    });
    expect(pickFiles.execute).not.toHaveBeenCalled();
  });

  it('Должен отвечать 404, если выбранный результат другой генерации удалили', async () => {
    mockReset(pickResultFiles);
    pickResultFiles.execute.mockResolvedValue({
      runs: [{ run: RUN, setName: 'Осень', files: [file('a')] }],
      missingIds: ['b'],
    });

    const error = await caught(
      startUpload.execute(MARIA, { fileIds: ['a', 'b'], folder: 'Лента' }),
    );

    expect(error?.getStatus()).toBe(HttpStatus.NOT_FOUND);
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it('Должен без токена объяснять, что Диск не подключён', async () => {
    disk.configured = false;

    const error = await caught(
      startUpload.execute(MARIA, { setId: SET_ID, runId: RUN_ID, folder: 'Обложки' }),
    );

    expect(error?.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(error?.message).toBe('Яндекс Диск не подключён');
    expect(error?.details).toContain('«Настройках»');
    expect(pickFiles.execute).not.toHaveBeenCalled();
  });

  it('Должен отвечать 404, если выбранный результат удалили', async () => {
    pickFiles.execute.mockResolvedValue({ run: RUN, files: [file('a')], missingIds: ['b'] });

    const error = await caught(
      startUpload.execute(MARIA, {
        setId: SET_ID,
        runId: RUN_ID,
        fileIds: ['a', 'b'],
        folder: 'Обложки',
      }),
    );

    expect(error?.getStatus()).toBe(HttpStatus.NOT_FOUND);
    expect(error?.message).toBe('Результат не найден');
    expect(runner.enqueue).not.toHaveBeenCalled();
  });

  it('Должен сразу показывать, что Диск отказал, — не 401, чтобы не сбросить вход на сайт', async () => {
    disk.createFolder = async () => {
      throw createDiskError('token-invalid', 'HTTP 401');
    };

    const error = await caught(
      startUpload.execute(MARIA, { setId: SET_ID, runId: RUN_ID, folder: 'Обложки' }),
    );

    expect(error?.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(error?.message).toBe('Яндекс Диск не принял токен');
    expect(runner.enqueue).not.toHaveBeenCalled();
    await expect(uploads.findByStatus(['queued'])).resolves.toEqual([]);
  });

  it('Должен объяснять, что на Диске кончилось место', async () => {
    disk.createFolder = async () => {
      throw createDiskError('storage-full', 'HTTP 507');
    };

    const error = await caught(
      startUpload.execute(MARIA, { setId: SET_ID, runId: RUN_ID, folder: 'Обложки' }),
    );

    expect(error?.getStatus()).toBe(HttpStatus.INSUFFICIENT_STORAGE);
    expect(error?.message).toBe('На Яндекс Диске закончилось место');
  });
});
