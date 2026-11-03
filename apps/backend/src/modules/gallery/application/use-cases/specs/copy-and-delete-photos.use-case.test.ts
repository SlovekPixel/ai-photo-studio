import { HttpStatus } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import type { IPhotoSetsRepositoryPort } from '~/modules/gallery/application/ports/photo-sets-repository.port';
import { PhotoSetWriterService } from '~/modules/gallery/application/services/photo-set-writer.service';
import { CopyPhotosUseCase } from '~/modules/gallery/application/use-cases/copy-photos.use-case';
import { DeletePhotoUseCase } from '~/modules/gallery/application/use-cases/delete-photo.use-case';
import type {
  NewPhotoType,
  PhotoRecordType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';
import type { ErrorWithDetails } from '~/shared/errors/error-with-details';

const MARIA: AuthUserType = { id: 'maria-id', login: 'maria', isAdmin: false };
const IVAN: AuthUserType = { id: 'ivan-id', login: 'ivan', isAdmin: false };
const ADMIN: AuthUserType = { id: 'admin', login: 'admin', isAdmin: true };

const photoSet = (id: string, name: string, ownerId: string): PhotoSetRecordType => ({
  id,
  name,
  ownerId,
  ownerLogin: ownerId.replace('-id', ''),
  storagePrefix: `upload/${name}`,
  createdAt: new Date('2026-10-30T10:00:00.000Z'),
  photosCount: 2,
  totalBytes: 30,
  runsCount: 0,
});

// исходный набор чужой: брать из него фото может любой вошедший
const SOURCE = photoSet('source-id', 'Осень', IVAN.id);
const TARGET = photoSet('target-id', 'Лучшее', MARIA.id);

const sourcePhoto = (name: string, size: number): PhotoRecordType => ({
  id: `${name}-id`,
  setId: SOURCE.id,
  name,
  storageKey: `upload/Осень/${name}`,
  mimeType: 'image/jpeg',
  size,
  createdAt: new Date(),
});

const PHOTOS = [sourcePhoto('Кадр 1.jpg', 10), sourcePhoto('Кадр 2.jpg', 20)];

const toRecord = (photo: NewPhotoType): PhotoRecordType => ({
  ...photo,
  id: `copy-of-${photo.name}`,
  setId: TARGET.id,
  createdAt: new Date(),
});

const caught = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error as ErrorWithDetails,
  );

describe('Фото набора', () => {
  const photoSets = mock<IPhotoSetsRepositoryPort>();
  const storage = mock<IFileStoragePort>();

  beforeEach(() => {
    mockReset(photoSets);
    mockReset(storage);
    photoSets.findById.mockImplementation(
      async (id) => [SOURCE, TARGET].find((set) => set.id === id) ?? null,
    );
    photoSets.findPhotos.mockResolvedValue(PHOTOS);
    photoSets.addPhotos.mockImplementation(async (_, photos) => ({
      status: 'added',
      photos: photos.map(toRecord),
      duplicates: [],
    }));
    photoSets.getUsedBytes.mockResolvedValue(1000);
    storage.copy.mockResolvedValue(undefined);
  });

  describe('CopyPhotosUseCase', () => {
    const copy = new CopyPhotosUseCase(
      photoSets,
      storage,
      new PhotoSetWriterService(photoSets, storage),
    );
    const ids = PHOTOS.map(({ id }) => id);

    it('Должен копировать отобранные фото в папку своего набора с теми же именами', async () => {
      const result = await copy.execute(
        TARGET.id,
        { sourceSetId: SOURCE.id, photoIds: ids },
        MARIA,
      );

      expect(photoSets.addPhotos).toHaveBeenCalledWith(
        TARGET.id,
        [
          {
            name: 'Кадр 1.jpg',
            mimeType: 'image/jpeg',
            size: 10,
            storageKey: 'upload/Лучшее/Кадр 1.jpg',
          },
          {
            name: 'Кадр 2.jpg',
            mimeType: 'image/jpeg',
            size: 20,
            storageKey: 'upload/Лучшее/Кадр 2.jpg',
          },
        ],
        expect.anything(),
      );
      expect(storage.copy).toHaveBeenCalledWith(
        'upload/Осень/Кадр 1.jpg',
        'upload/Лучшее/Кадр 1.jpg',
      );
      expect(storage.copy).toHaveBeenCalledWith(
        'upload/Осень/Кадр 2.jpg',
        'upload/Лучшее/Кадр 2.jpg',
      );
      expect(result.uploaded.map(({ name }) => name)).toEqual(['Кадр 1.jpg', 'Кадр 2.jpg']);
      expect(result.rejected).toEqual([]);
    });

    it('Должен перечислять пропавшие из исходного набора и не копировать фото дважды', async () => {
      const gone = '7f1d0c62-4a8b-4c55-9f3e-0b2a6c1d9e11';

      const result = await copy.execute(
        TARGET.id,
        { sourceSetId: SOURCE.id, photoIds: [ids[0]!, ids[0]!, gone] },
        MARIA,
      );

      expect(storage.copy).toHaveBeenCalledOnce();
      expect(result.rejected).toEqual([
        { name: gone, reason: 'Фото больше нет в исходном наборе' },
      ]);
    });

    it('Должен убирать из описи фото, которое не скопировалось', async () => {
      storage.copy.mockImplementation(async (source) => {
        if (source.endsWith('Кадр 2.jpg')) throw new Error('S3 не ответил');
      });

      const result = await copy.execute(
        TARGET.id,
        { sourceSetId: SOURCE.id, photoIds: ids },
        MARIA,
      );

      expect(photoSets.deletePhotos).toHaveBeenCalledWith(['copy-of-Кадр 2.jpg']);
      expect(result.uploaded.map(({ name }) => name)).toEqual(['Кадр 1.jpg']);
      expect(result.rejected).toEqual([
        { name: 'Кадр 2.jpg', reason: 'Не удалось сохранить файл' },
      ]);
    });

    it.each([
      [
        'в тот же набор',
        SOURCE.id,
        SOURCE.id,
        MARIA,
        HttpStatus.BAD_REQUEST,
        'Копировать фото можно только в другой набор',
      ],
      [
        'в чужой набор',
        TARGET.id,
        SOURCE.id,
        IVAN,
        HttpStatus.FORBIDDEN,
        'Менять набор может только его автор или администратор',
      ],
      [
        'в несуществующий набор',
        'missing',
        SOURCE.id,
        MARIA,
        HttpStatus.NOT_FOUND,
        'Набор не найден',
      ],
      [
        'из несуществующего набора',
        TARGET.id,
        'missing',
        MARIA,
        HttpStatus.NOT_FOUND,
        'Набор, из которого копируются фото, не найден',
      ],
    ] as const)(
      'Должен не копировать %s',
      async (_, targetId, sourceSetId, user, status, message) => {
        const error = await caught(copy.execute(targetId, { sourceSetId, photoIds: ids }, user));

        expect(error?.getStatus()).toBe(status);
        expect(error?.message).toBe(message);
        expect(storage.copy).not.toHaveBeenCalled();
      },
    );

    it('Должен давать администратору копировать в чужой набор', async () => {
      await copy.execute(TARGET.id, { sourceSetId: SOURCE.id, photoIds: ids }, ADMIN);

      expect(storage.copy).toHaveBeenCalledTimes(2);
    });
  });

  describe('DeletePhotoUseCase', () => {
    const deletePhoto = new DeletePhotoUseCase(photoSets, storage);
    const photo = PHOTOS[0]!;

    beforeEach(() => {
      photoSets.findPhoto.mockResolvedValue(photo);
    });

    it('Должен удалять сначала файл, потом фото из набора и отдавать набор с освободившимся местом', async () => {
      const order: string[] = [];
      storage.delete.mockImplementation(async () => void order.push('file'));
      photoSets.deletePhotos.mockImplementation(async () => void order.push('record'));

      const { photo: deleted, result } = await deletePhoto.execute(SOURCE.id, photo.id, IVAN);

      expect(storage.delete).toHaveBeenCalledWith([photo.storageKey]);
      expect(photoSets.deletePhotos).toHaveBeenCalledWith([photo.id]);
      expect(order).toEqual(['file', 'record']);
      expect(deleted).toBe(photo);
      expect(result).toMatchObject({
        set: { id: SOURCE.id, canManage: true },
        usage: { usedBytes: 1000 },
      });
    });

    it('Должен оставлять фото в наборе, если хранилище не удалило файл', async () => {
      storage.delete.mockRejectedValue(new Error('S3 не ответил'));

      await expect(deletePhoto.execute(SOURCE.id, photo.id, IVAN)).rejects.toThrow('S3 не ответил');
      expect(photoSets.deletePhotos).not.toHaveBeenCalled();
    });

    it.each([
      ['чужого набора', SOURCE.id, MARIA, HttpStatus.FORBIDDEN],
      ['несуществующего набора', 'missing', IVAN, HttpStatus.NOT_FOUND],
    ] as const)('Должен не удалять фото %s', async (_, setId, user, status) => {
      const error = await caught(deletePhoto.execute(setId, photo.id, user));

      expect(error?.getStatus()).toBe(status);
      expect(storage.delete).not.toHaveBeenCalled();
    });

    it('Должен отвечать 404, если фото в наборе нет', async () => {
      photoSets.findPhoto.mockResolvedValue(null);

      const error = await caught(deletePhoto.execute(SOURCE.id, photo.id, ADMIN));

      expect(error?.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(error?.message).toBe('Фото не найдено');
    });
  });
});
