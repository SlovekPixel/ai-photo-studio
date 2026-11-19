import { HttpStatus } from '@nestjs/common';
import { PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
import type { AuthUserType } from 'types/auth';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import type { IPhotoSetsRepositoryPort } from '~/modules/gallery/application/ports/photo-sets-repository.port';
import type { IResultRunsRepositoryPort } from '~/modules/gallery/application/ports/result-runs-repository.port';
import { AttachRunInputsUseCase } from '~/modules/gallery/application/use-cases/attach-run-inputs.use-case';
import { DeleteResultFileUseCase } from '~/modules/gallery/application/use-cases/delete-result-file.use-case';
import { DeleteResultRunUseCase } from '~/modules/gallery/application/use-cases/delete-result-run.use-case';
import type { PhotoSetRecordType } from '~/modules/gallery/domain/types/photo-set.type';
import type {
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';
import type { ErrorWithDetails } from '~/shared/errors/error-with-details';

const MARIA: AuthUserType = { id: 'maria-id', login: 'maria', isAdmin: false };
const IVAN: AuthUserType = { id: 'ivan-id', login: 'ivan', isAdmin: false };
const ADMIN: AuthUserType = { id: 'admin', login: 'admin', isAdmin: true };

// набор Ивана, а генерацию в него запускала Мария
const SET: PhotoSetRecordType = {
  id: 'set-id',
  name: 'Осень',
  section: 'product',
  categoryId: 'category-id',
  categoryName: 'Джинсы',
  wbFolder: null,
  ownerId: IVAN.id,
  ownerLogin: 'ivan',
  storagePrefix: 'upload/Осень',
  createdAt: new Date(),
  photosCount: 2,
  totalBytes: 30,
  runsCount: 1,
};

const RUN: ResultRunRecordType = {
  id: 'run-id',
  name: 'Тест',
  setId: 'set-id',
  folder: 'gpt-covers_2026-11-01_14-05-07',
  storagePrefix: 'upload/Осень/results/gpt-covers_2026-11-01_14-05-07',
  workflow: 'gpt-covers',
  ownerId: 'maria-id',
  ownerLogin: 'maria',
  createdAt: new Date(),
  filesCount: 1,
  totalBytes: 10,
};

const INPUT = {
  name: 'base.png',
  storageKey: 'generations/run-id/input.png',
  mimeType: 'image/png' as const,
  size: 10,
};

const RESULT: ResultFileRecordType = {
  id: 'file-id',
  runId: RUN.id,
  name: 'Кадр 1_00001_.png',
  storageKey: `${RUN.storagePrefix}/Кадр 1_00001_.png`,
  mimeType: 'image/png',
  size: 10,
  createdAt: new Date(),
};

describe('Файлы папки генерации', () => {
  const resultRuns = mock<IResultRunsRepositoryPort>();
  const photoSets = mock<IPhotoSetsRepositoryPort>();
  const storage = mock<IFileStoragePort>();

  beforeEach(() => {
    mockReset(resultRuns);
    mockReset(photoSets);
    mockReset(storage);
  });

  describe('DeleteResultFileUseCase', () => {
    const deleteFile = new DeleteResultFileUseCase(photoSets, resultRuns, storage);

    const caught = (user: AuthUserType, setId = SET.id) =>
      deleteFile.execute(setId, RUN.id, RESULT.id, user).then(
        () => null,
        (error: unknown) => error as ErrorWithDetails,
      );

    beforeEach(() => {
      resultRuns.findFile.mockResolvedValue(RESULT);
      photoSets.findById.mockResolvedValue(SET);
      photoSets.getUsedBytes.mockResolvedValue(20);
    });

    it.each([
      ['автору генерации', MARIA],
      ['администратору', ADMIN],
    ])('Должен давать %s удалить результат: сначала файл, потом опись', async (_, user) => {
      // до удаления — один результат, после — ни одного
      resultRuns.findById
        .mockResolvedValueOnce(RUN)
        .mockResolvedValueOnce({ ...RUN, filesCount: 0, totalBytes: 0 });

      const { file, setName, result } = await deleteFile.execute(SET.id, RUN.id, RESULT.id, user);

      expect(storage.delete).toHaveBeenCalledWith([RESULT.storageKey]);
      expect(resultRuns.deleteFile).toHaveBeenCalledWith(RESULT.id);
      expect(storage.delete.mock.invocationCallOrder[0]).toBeLessThan(
        resultRuns.deleteFile.mock.invocationCallOrder[0]!,
      );
      expect(file).toBe(RESULT);
      expect(setName).toBe('Осень');
      expect(result.run).toMatchObject({ id: RUN.id, filesCount: 0, totalBytes: 0 });
      expect(result.set).toMatchObject({ id: SET.id, canManage: user.isAdmin });
      expect(result.usage).toEqual({ usedBytes: 20, limitBytes: PHOTO_STORAGE_LIMIT_BYTES });
    });

    it('Должен не давать удалить результат автору набора, если генерацию запускал другой', async () => {
      resultRuns.findById.mockResolvedValue(RUN);

      const error = await caught(IVAN);

      expect(error?.getStatus()).toBe(HttpStatus.FORBIDDEN);
      expect(error?.message).toBe('Удалять результаты генерации может её автор или администратор');
      expect(storage.delete).not.toHaveBeenCalled();
    });

    it('Должен не находить генерацию другого набора и уже удалённый результат', async () => {
      resultRuns.findById.mockResolvedValue(RUN);

      const otherSet = await caught(MARIA, 'other-set-id');
      expect(otherSet?.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(otherSet?.message).toBe('Генерация не найдена в наборе');

      resultRuns.findFile.mockResolvedValue(null);
      const gone = await caught(MARIA);
      expect(gone?.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(gone?.message).toBe('Результат не найден');
      expect(storage.delete).not.toHaveBeenCalled();
    });

    it('Должен оставлять результат в описи, если хранилище подвело: удаление можно повторить', async () => {
      resultRuns.findById.mockResolvedValue(RUN);
      storage.delete.mockRejectedValue(new Error('S3 недоступен'));

      await expect(deleteFile.execute(SET.id, RUN.id, RESULT.id, MARIA)).rejects.toThrow(
        'S3 недоступен',
      );
      expect(resultRuns.deleteFile).not.toHaveBeenCalled();
    });
  });

  describe('AttachRunInputsUseCase', () => {
    const attach = new AttachRunInputsUseCase(resultRuns);

    it('Должен записывать изображения формы в опись с общим лимитом места', async () => {
      resultRuns.addInputs.mockResolvedValue('added');

      await attach.execute(RUN.id, [INPUT]);

      expect(resultRuns.addInputs).toHaveBeenCalledWith(RUN.id, [INPUT], PHOTO_STORAGE_LIMIT_BYTES);
    });

    it('Должен ничего не трогать, если изображений формы нет', async () => {
      await attach.execute(RUN.id, []);

      expect(resultRuns.addInputs).not.toHaveBeenCalled();
    });

    it.each([
      ['storage-full', HttpStatus.CONFLICT, 'Не хватает места для изображений из формы'],
      ['run-not-found', HttpStatus.NOT_FOUND, 'Набор для результатов удалён'],
    ] as const)('Должен объяснять отказ %s', async (result, status, message) => {
      resultRuns.addInputs.mockResolvedValue(result);

      const error = await attach.execute(RUN.id, [INPUT]).then(
        () => null,
        (caught: unknown) => caught as ErrorWithDetails,
      );

      expect(error?.getStatus()).toBe(status);
      expect(error?.message).toBe(message);
    });
  });

  describe('DeleteResultRunUseCase', () => {
    const deleteRun = new DeleteResultRunUseCase(resultRuns, storage);

    it('Должен стирать изображения формы и папку результатов, потом опись', async () => {
      resultRuns.findById.mockResolvedValue(RUN);
      resultRuns.findInputKeys.mockResolvedValue([INPUT.storageKey]);

      await deleteRun.execute(RUN.id);

      expect(storage.delete).toHaveBeenCalledWith([INPUT.storageKey]);
      expect(storage.deleteByPrefix).toHaveBeenCalledWith(RUN.storagePrefix);
      expect(resultRuns.delete).toHaveBeenCalledWith(RUN.id);
      expect(storage.deleteByPrefix.mock.invocationCallOrder[0]).toBeLessThan(
        resultRuns.delete.mock.invocationCallOrder[0]!,
      );
    });

    it('Должен оставлять опись, если хранилище подвело: удаление можно повторить', async () => {
      resultRuns.findById.mockResolvedValue(RUN);
      resultRuns.findInputKeys.mockResolvedValue([]);
      storage.deleteByPrefix.mockRejectedValue(new Error('S3 недоступен'));

      await expect(deleteRun.execute(RUN.id)).rejects.toThrow('S3 недоступен');
      expect(resultRuns.delete).not.toHaveBeenCalled();
    });

    it('Должен ничего не делать, если папки нет', async () => {
      resultRuns.findById.mockResolvedValue(null);

      await deleteRun.execute(RUN.id);

      expect(storage.deleteByPrefix).not.toHaveBeenCalled();
      expect(resultRuns.delete).not.toHaveBeenCalled();
    });
  });
});
