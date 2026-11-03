import { HttpStatus } from '@nestjs/common';
import { PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import type { IResultRunsRepositoryPort } from '~/modules/gallery/application/ports/result-runs-repository.port';
import { AttachRunInputsUseCase } from '~/modules/gallery/application/use-cases/attach-run-inputs.use-case';
import { DeleteResultRunUseCase } from '~/modules/gallery/application/use-cases/delete-result-run.use-case';
import type { ResultRunRecordType } from '~/modules/gallery/domain/types/result-run.type';
import type { ErrorWithDetails } from '~/shared/errors/error-with-details';

const RUN: ResultRunRecordType = {
  id: 'run-id',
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

describe('Файлы папки генерации', () => {
  const resultRuns = mock<IResultRunsRepositoryPort>();
  const storage = mock<IFileStoragePort>();

  beforeEach(() => {
    mockReset(resultRuns);
    mockReset(storage);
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
