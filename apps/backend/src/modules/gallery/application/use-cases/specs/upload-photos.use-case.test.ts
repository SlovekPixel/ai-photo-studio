import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
import type { AuthUserType } from 'types/auth';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import type { IPhotoSetsRepositoryPort } from '~/modules/gallery/application/ports/photo-sets-repository.port';
import { PhotoSetWriterService } from '~/modules/gallery/application/services/photo-set-writer.service';
import { UploadPhotosUseCase } from '~/modules/gallery/application/use-cases/upload-photos.use-case';
import type {
  NewPhotoType,
  PhotoRecordType,
  PhotoSetRecordType,
} from '~/modules/gallery/domain/types/photo-set.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

const MARIA: AuthUserType = { id: 'maria-id', login: 'maria', isAdmin: false };
const IVAN: AuthUserType = { id: 'ivan-id', login: 'ivan', isAdmin: false };
const ADMIN: AuthUserType = { id: 'admin', login: 'admin', isAdmin: true };

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);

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
  createdAt: new Date('2026-10-30T10:00:00.000Z'),
  photosCount: 0,
  totalBytes: 0,
  runsCount: 0,
};

const toRecord = (photo: NewPhotoType): PhotoRecordType => ({
  ...photo,
  id: `${photo.name}-id`,
  setId: SET.id,
  createdAt: new Date(),
});

describe('UploadPhotosUseCase', () => {
  const photoSets = mock<IPhotoSetsRepositoryPort>();
  const storage = mock<IFileStoragePort>();
  const useCase = new UploadPhotosUseCase(
    photoSets,
    storage,
    new PhotoSetWriterService(photoSets, storage),
  );

  beforeEach(() => {
    photoSets.findById.mockReset().mockResolvedValue(SET);
    photoSets.addPhotos.mockReset().mockImplementation(async (_, photos) => ({
      status: 'added',
      photos: photos.map(toRecord),
      duplicates: [],
    }));
    photoSets.getUsedBytes.mockReset().mockResolvedValue(5);
    photoSets.deletePhotos.mockReset();
    storage.put.mockReset().mockResolvedValue(undefined);
    storage.delete.mockReset();
  });

  it('Должен сохранять фото в папку набора, а не-фото — перечислять с причиной', async () => {
    const result = await useCase.execute(
      SET.id,
      [
        { originalName: 'a.jpg', data: JPEG },
        { originalName: 'notes.txt', data: JPEG },
        { originalName: 'fake.png', data: Buffer.from('<html>') },
        { originalName: 'A.JPG', data: JPEG },
      ],
      ADMIN,
    );

    expect(photoSets.addPhotos).toHaveBeenCalledWith(
      SET.id,
      [
        {
          name: 'a.jpg',
          mimeType: 'image/jpeg',
          size: JPEG.length,
          storageKey: 'upload/Осень/a.jpg',
        },
      ],
      { maxTotalBytes: PHOTO_STORAGE_LIMIT_BYTES, maxPhotosPerSet: 5000 },
    );
    expect(storage.put).toHaveBeenCalledWith('upload/Осень/a.jpg', JPEG, 'image/jpeg');
    expect(result.uploaded).toEqual([{ id: 'a.jpg-id', name: 'a.jpg', size: JPEG.length }]);
    expect(result.rejected).toEqual([
      { name: 'notes.txt', reason: 'Расширение не .png, .jpg, .jpeg или .webp' },
      { name: 'fake.png', reason: 'Файл не похож на изображение PNG, JPEG или WebP' },
      { name: 'A.JPG', reason: 'В наборе уже есть файл с таким именем' },
    ]);
    expect(result.usage).toEqual({ usedBytes: 5, limitBytes: PHOTO_STORAGE_LIMIT_BYTES });
  });

  it('Должен пускать только администратора — даже автор набора фото не догрузит', async () => {
    await expect(
      useCase.execute(SET.id, [{ originalName: 'a.jpg', data: JPEG }], ADMIN),
    ).resolves.toMatchObject({ uploaded: [{ name: 'a.jpg' }] });
    for (const user of [MARIA, IVAN])
      await expect(
        useCase.execute(SET.id, [{ originalName: 'a.jpg', data: JPEG }], user),
      ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('Должен отвечать 409 с объяснением, если часть не влезает в хранилище', async () => {
    photoSets.addPhotos.mockResolvedValue({ status: 'storage-full' });

    const error = await useCase
      .execute(SET.id, [{ originalName: 'a.jpg', data: JPEG }], ADMIN)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ErrorWithDetails);
    expect((error as ErrorWithDetails).getStatus()).toBe(409);
    expect((error as ErrorWithDetails).message).toBe('Не хватает места для фото');
    expect((error as ErrorWithDetails).details).toMatch(/40 ГБ/);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('Должен убирать из описи фото, которые не удалось записать', async () => {
    storage.put.mockImplementation(async (key) => {
      if (key.endsWith('b.jpg')) throw new Error('disk full');
    });

    const result = await useCase.execute(
      SET.id,
      [
        { originalName: 'a.jpg', data: JPEG },
        { originalName: 'b.jpg', data: JPEG },
      ],
      ADMIN,
    );

    expect(photoSets.deletePhotos).toHaveBeenCalledWith(['b.jpg-id']);
    expect(result.uploaded.map(({ name }) => name)).toEqual(['a.jpg']);
    expect(result.rejected).toEqual([{ name: 'b.jpg', reason: 'Не удалось сохранить файл' }]);
  });

  it('Должен отвечать ошибкой хранилища, если не записалось ни одно фото', async () => {
    const outage = new ErrorWithDetails({ status: 503, message: 'Хранилище S3 недоступно' });
    storage.put.mockRejectedValue(outage);

    await expect(
      useCase.execute(
        SET.id,
        [
          { originalName: 'a.jpg', data: JPEG },
          { originalName: 'b.jpg', data: JPEG },
        ],
        ADMIN,
      ),
    ).rejects.toBe(outage);
    expect(photoSets.deletePhotos).toHaveBeenCalledWith(['a.jpg-id', 'b.jpg-id']);
  });

  it('Должен стирать записанное, если набор удалили во время загрузки', async () => {
    photoSets.findById.mockResolvedValueOnce(SET).mockResolvedValueOnce(null);

    await expect(
      useCase.execute(SET.id, [{ originalName: 'a.jpg', data: JPEG }], ADMIN),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.delete).toHaveBeenCalledWith(['upload/Осень/a.jpg']);
  });

  it('Должен не трогать опись и хранилище, если среди файлов нет ни одного фото', async () => {
    const result = await useCase.execute(
      SET.id,
      [{ originalName: 'notes.txt', data: Buffer.from('текст') }],
      ADMIN,
    );

    expect(photoSets.addPhotos).not.toHaveBeenCalled();
    expect(storage.put).not.toHaveBeenCalled();
    expect(result.uploaded).toEqual([]);
    expect(result.rejected).toHaveLength(1);
  });
});
