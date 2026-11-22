import { NotFoundException } from '@nestjs/common';
import { PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
import type { AuthUserType } from 'types/auth';
import type { StorageUsageType } from 'types/gallery';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import type { GetStorageUsageUseCase } from '~/modules/gallery/application/use-cases/get-storage-usage.use-case';
import type { ILogoOverlayPort } from '~/modules/logo-overlay/application/ports/logo-overlay.port';
import type { ILogoRunsRepositoryPort } from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { LogoRunLocksService } from '~/modules/logo-overlay/application/services/logo-run-locks.service';
import { VisibleLogoRunService } from '~/modules/logo-overlay/application/services/visible-logo-run.service';
import { AddLogoPhotosUseCase } from '~/modules/logo-overlay/application/use-cases/add-logo-photos.use-case';
import type {
  LogoFileRecordType,
  LogoRunRecordType,
  NewLogoFileType,
} from '~/modules/logo-overlay/domain/types/logo-run.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

const MARIA: AuthUserType = { id: 'maria-id', login: 'maria', isAdmin: false };
const IVAN: AuthUserType = { id: 'ivan-id', login: 'ivan', isAdmin: false };
const ADMIN: AuthUserType = { id: 'admin', login: 'admin', isAdmin: true };

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const USAGE: StorageUsageType = { usedBytes: 10, limitBytes: PHOTO_STORAGE_LIMIT_BYTES };

const RUN: LogoRunRecordType = {
  id: 'run-id',
  name: 'maria_22.11.2026_1795000000',
  ownerId: MARIA.id,
  ownerLogin: MARIA.login,
  storagePrefix: 'logo-overlays/run-id',
  createdAt: new Date('2026-11-22T10:00:00.000Z'),
  filesCount: 0,
  totalBytes: 0,
};

const toRecord = (file: NewLogoFileType): LogoFileRecordType => ({
  ...file,
  id: `${file.name}-id`,
  runId: RUN.id,
  createdAt: new Date(),
});

describe('AddLogoPhotosUseCase', () => {
  const runs = mock<ILogoRunsRepositoryPort>();
  const overlay = mock<ILogoOverlayPort>();
  const storage = mock<IFileStoragePort>();
  const usage = mock<GetStorageUsageUseCase>();
  let locks: LogoRunLocksService;
  let useCase: AddLogoPhotosUseCase;

  beforeEach(() => {
    locks = new LogoRunLocksService();
    useCase = new AddLogoPhotosUseCase(
      runs,
      overlay,
      storage,
      new VisibleLogoRunService(runs),
      usage,
      locks,
    );
    runs.findById.mockReset().mockResolvedValue(RUN);
    runs.addFile.mockReset().mockImplementation(async (_, file) => toRecord(file));
    runs.deleteFiles.mockReset();
    overlay.apply
      .mockReset()
      .mockImplementation(async (data) => Buffer.concat([data, Buffer.from('+logo')]));
    storage.isConfigured.mockReset().mockResolvedValue(true);
    storage.put.mockReset().mockResolvedValue(undefined);
    usage.execute.mockReset().mockResolvedValue(USAGE);
  });

  it('Должен класть в папку запуска фото уже с логотипом, а не-фото — перечислять с причиной', async () => {
    const result = await useCase.execute(
      RUN.id,
      [
        { originalName: 'a.png', data: PNG },
        { originalName: 'notes.txt', data: PNG },
        { originalName: 'fake.jpg', data: Buffer.from('<html>') },
        { originalName: 'b.jpg', data: JPEG },
      ],
      MARIA,
    );

    expect(storage.put).toHaveBeenCalledWith(
      'logo-overlays/run-id/a.png',
      Buffer.concat([PNG, Buffer.from('+logo')]),
      'image/png',
    );
    expect(storage.put).toHaveBeenCalledWith(
      'logo-overlays/run-id/b.jpg',
      expect.any(Buffer),
      'image/jpeg',
    );
    // исходник не сохраняется нигде — только результат
    expect(storage.put).toHaveBeenCalledTimes(2);
    expect(result.processed.map(({ name }) => name)).toEqual(['a.png', 'b.jpg']);
    expect(result.rejected).toEqual([
      { name: 'notes.txt', reason: 'Расширение не .png, .jpg, .jpeg или .webp' },
      { name: 'fake.jpg', reason: 'Файл не похож на изображение PNG, JPEG или WebP' },
    ]);
    expect(result.usage).toEqual(USAGE);
  });

  it('Должен не принимать фото, пока у пользователя идёт другой запуск', async () => {
    locks.acquire(MARIA.id, 'other-run');

    const error = await useCase
      .execute(RUN.id, [{ originalName: 'a.png', data: PNG }], MARIA)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ErrorWithDetails);
    expect(error).toMatchObject({ message: 'У вас уже идёт добавление логотипа' });
    expect(overlay.apply).not.toHaveBeenCalled();
  });

  it('Должен выбирать формат результата по расширению файла', async () => {
    await useCase.execute(RUN.id, [{ originalName: 'png-inside.jpg', data: PNG }], MARIA);

    expect(overlay.apply).toHaveBeenCalledWith(PNG, 'image/jpeg');
    expect(storage.put).toHaveBeenCalledWith(expect.any(String), expect.any(Buffer), 'image/jpeg');
  });

  it('Должен давать повтору имени номер, как приложение', async () => {
    runs.addFile
      .mockResolvedValueOnce('name-taken')
      .mockResolvedValueOnce('name-taken')
      .mockImplementation(async (_, file) => toRecord(file));

    const result = await useCase.execute(RUN.id, [{ originalName: 'a.png', data: PNG }], MARIA);

    expect(runs.addFile.mock.calls.map(([, file]) => file.name)).toEqual([
      'a.png',
      'a_2.png',
      'a_3.png',
    ]);
    expect(result.processed).toEqual([{ id: 'a_3.png-id', name: 'a_3.png', size: PNG.length + 5 }]);
    expect(storage.put).toHaveBeenCalledWith(
      'logo-overlays/run-id/a_3.png',
      expect.any(Buffer),
      'image/png',
    );
  });

  it('Должен пропускать фото, на которое логотип не наложился, и продолжать с остальными', async () => {
    overlay.apply.mockRejectedValueOnce(new Error('битый файл'));

    const result = await useCase.execute(
      RUN.id,
      [
        { originalName: 'broken.png', data: PNG },
        { originalName: 'ok.png', data: PNG },
      ],
      MARIA,
    );

    expect(result.rejected).toEqual([
      { name: 'broken.png', reason: 'Не удалось наложить логотип' },
    ]);
    expect(result.processed.map(({ name }) => name)).toEqual(['ok.png']);
  });

  it('Должен убирать запись, если файл не лёг в хранилище', async () => {
    storage.put.mockRejectedValueOnce(new Error('S3 недоступен'));

    const result = await useCase.execute(RUN.id, [{ originalName: 'a.png', data: PNG }], MARIA);

    expect(runs.deleteFiles).toHaveBeenCalledWith(['a.png-id']);
    expect(result.rejected).toEqual([{ name: 'a.png', reason: 'Не удалось сохранить фото' }]);
  });

  it('Должен отказывать сразу, если запуск переполнится, — ничего не обрабатывая', async () => {
    runs.findById.mockResolvedValue({ ...RUN, filesCount: 199 });

    const error = await useCase
      .execute(
        RUN.id,
        [
          { originalName: 'a.png', data: PNG },
          { originalName: 'b.png', data: PNG },
        ],
        MARIA,
      )
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ErrorWithDetails);
    expect(error).toMatchObject({ message: 'В одном запуске — не больше 200 фото' });
    expect(overlay.apply).not.toHaveBeenCalled();
  });

  it('Должен отказывать, когда кончилось место в хранилище', async () => {
    runs.addFile.mockResolvedValue('storage-full');

    await expect(
      useCase.execute(RUN.id, [{ originalName: 'a.png', data: PNG }], MARIA),
    ).rejects.toBeInstanceOf(ErrorWithDetails);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('Должен для чужого пользователя делать вид, что запуска нет, а администратора пускать', async () => {
    await expect(
      useCase.execute(RUN.id, [{ originalName: 'a.png', data: PNG }], IVAN),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(overlay.apply).not.toHaveBeenCalled();

    await expect(
      useCase.execute(RUN.id, [{ originalName: 'a.png', data: PNG }], ADMIN),
    ).resolves.toMatchObject({ processed: [{ name: 'a.png' }] });
  });
});
