import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import type { IPhotoSetsRepositoryPort } from '~/modules/gallery/application/ports/photo-sets-repository.port';
import type { IResultRunsRepositoryPort } from '~/modules/gallery/application/ports/result-runs-repository.port';
import { DeletePhotoSetUseCase } from '~/modules/gallery/application/use-cases/delete-photo-set.use-case';
import type { PhotoSetRecordType } from '~/modules/gallery/domain/types/photo-set.type';

const MARIA: AuthUserType = { id: 'maria-id', login: 'maria', isAdmin: false };
const ADMIN: AuthUserType = { id: 'admin', login: 'admin', isAdmin: true };

const SET: PhotoSetRecordType = {
  id: 'set-id',
  name: 'Осень',
  section: 'product',
  categoryId: 'category-id',
  categoryName: 'Джинсы',
  wbFolder: null,
  ownerId: MARIA.id,
  ownerLogin: MARIA.login,
  storagePrefix: 'upload/Осень',
  createdAt: new Date(),
  photosCount: 2,
  totalBytes: 10,
  runsCount: 0,
};

describe('DeletePhotoSetUseCase', () => {
  const photoSets = mock<IPhotoSetsRepositoryPort>();
  const resultRuns = mock<IResultRunsRepositoryPort>();
  const storage = mock<IFileStoragePort>();
  const useCase = new DeletePhotoSetUseCase(photoSets, resultRuns, storage);

  beforeEach(() => {
    photoSets.findById.mockReset().mockResolvedValue(SET);
    photoSets.delete.mockReset().mockResolvedValue(true);
    resultRuns.findInputKeysBySet.mockReset().mockResolvedValue([]);
    storage.delete.mockReset().mockResolvedValue(undefined);
    storage.deleteByPrefix.mockReset().mockResolvedValue(undefined);
  });

  it('Должен стирать папку набора, а потом опись', async () => {
    await expect(useCase.execute(SET.id, ADMIN)).resolves.toBe(SET);

    expect(storage.deleteByPrefix).toHaveBeenCalledWith('upload/Осень');
    expect(photoSets.delete).toHaveBeenCalledWith(SET.id);
    expect(storage.deleteByPrefix.mock.invocationCallOrder[0]).toBeLessThan(
      photoSets.delete.mock.invocationCallOrder[0]!,
    );
  });

  it('Должен стирать и изображения форм генераций набора: они лежат не в его папке', async () => {
    resultRuns.findInputKeysBySet.mockResolvedValue(['generations/job-1/input.png']);

    await useCase.execute(SET.id, ADMIN);

    expect(resultRuns.findInputKeysBySet).toHaveBeenCalledWith(SET.id);
    expect(storage.delete).toHaveBeenCalledWith(['generations/job-1/input.png']);
    expect(storage.delete.mock.invocationCallOrder[0]).toBeLessThan(
      photoSets.delete.mock.invocationCallOrder[0]!,
    );
  });

  it('Должен оставлять набор в описи, если хранилище не удалило файлы: удаление можно повторить', async () => {
    storage.deleteByPrefix.mockRejectedValue(new Error('EBUSY'));

    await expect(useCase.execute(SET.id, ADMIN)).rejects.toThrow('EBUSY');
    expect(photoSets.delete).not.toHaveBeenCalled();
  });

  it('Должен давать удалять наборы только администратору, даже не автору', async () => {
    await expect(useCase.execute(SET.id, MARIA)).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.deleteByPrefix).not.toHaveBeenCalled();
  });

  it('Должен отвечать 404, если набора нет', async () => {
    photoSets.findById.mockResolvedValue(null);

    await expect(useCase.execute(SET.id, ADMIN)).rejects.toBeInstanceOf(NotFoundException);
  });
});
