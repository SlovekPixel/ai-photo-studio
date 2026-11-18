import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import type { IPhotoSetsRepositoryPort } from '~/modules/gallery/application/ports/photo-sets-repository.port';
import { DeletePhotosUseCase } from '~/modules/gallery/application/use-cases/delete-photos.use-case';
import type {
  PhotoRecordType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';

const MARIA: AuthUserType = { id: 'maria-id', login: 'maria', isAdmin: false };
const ADMIN: AuthUserType = { id: 'admin', login: 'admin', isAdmin: true };

const SET: PhotoSetRecordType = {
  id: 'set-id',
  name: 'PK-010',
  section: 'product',
  categoryId: 'category-id',
  categoryName: 'Джинсы',
  wbFolder: null,
  ownerId: ADMIN.id,
  ownerLogin: ADMIN.login,
  storagePrefix: 'Исходные фото товара/Джинсы/PK-010',
  createdAt: new Date(),
  photosCount: 3,
  totalBytes: 30,
  runsCount: 0,
};

const photo = (name: string): PhotoRecordType => ({
  id: `${name}-id`,
  setId: SET.id,
  name,
  storageKey: `${SET.storagePrefix}/${name}`,
  mimeType: 'image/jpeg',
  size: 10,
  createdAt: new Date(),
});

describe('DeletePhotosUseCase', () => {
  const photoSets = mock<IPhotoSetsRepositoryPort>();
  const storage = mock<IFileStoragePort>();
  const useCase = new DeletePhotosUseCase(photoSets, storage);

  beforeEach(() => {
    mockReset(photoSets);
    mockReset(storage);
    photoSets.findById.mockResolvedValue(SET);
    photoSets.findPhotos.mockResolvedValue([photo('a.jpg'), photo('b.jpg'), photo('c.jpg')]);
    photoSets.getUsedBytes.mockResolvedValue(10);
  });

  it('Должен стирать файлы отобранных фото, потом опись, и пропускать уже удалённые', async () => {
    const { photos, result } = await useCase.execute(
      SET.id,
      { photoIds: ['a.jpg-id', 'c.jpg-id', 'gone-id'] },
      ADMIN,
    );

    expect(photos.map(({ name }) => name)).toEqual(['a.jpg', 'c.jpg']);
    expect(storage.delete).toHaveBeenCalledWith([
      'Исходные фото товара/Джинсы/PK-010/a.jpg',
      'Исходные фото товара/Джинсы/PK-010/c.jpg',
    ]);
    expect(photoSets.deletePhotos).toHaveBeenCalledWith(['a.jpg-id', 'c.jpg-id']);
    expect(storage.delete.mock.invocationCallOrder[0]).toBeLessThan(
      photoSets.deletePhotos.mock.invocationCallOrder[0]!,
    );
    expect(result.usage.usedBytes).toBe(10);
    expect(result.set).toMatchObject({
      id: SET.id,
      path: ['Исходные фото товара', 'Джинсы', 'PK-010'],
    });
  });

  it('Должен оставлять опись, если хранилище не удалило файлы: удаление можно повторить', async () => {
    storage.delete.mockRejectedValue(new Error('EBUSY'));

    await expect(useCase.execute(SET.id, { photoIds: ['a.jpg-id'] }, ADMIN)).rejects.toThrow(
      'EBUSY',
    );
    expect(photoSets.deletePhotos).not.toHaveBeenCalled();
  });

  it('Должен давать удалять только администратору и отвечать 404 без набора', async () => {
    await expect(useCase.execute(SET.id, { photoIds: ['a.jpg-id'] }, MARIA)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    photoSets.findById.mockResolvedValue(null);
    await expect(useCase.execute(SET.id, { photoIds: ['a.jpg-id'] }, ADMIN)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(storage.delete).not.toHaveBeenCalled();
  });
});
