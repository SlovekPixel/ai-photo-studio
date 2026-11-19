import { beforeEach, describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';
import { InMemoryFileStorage } from '~/core/storage/specs/in-memory-file-storage';
import type { IResultRunsRepositoryPort } from '~/modules/gallery/application/ports/result-runs-repository.port';
import { SaveResultFileUseCase } from '~/modules/gallery/application/use-cases/save-result-file.use-case';
import type { ResultRunRecordType } from '~/modules/gallery/domain/types/result-run.type';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

const RUN: ResultRunRecordType = {
  id: 'run-id',
  name: 'Тест',
  setId: 'set-id',
  folder: 'nbp-covers_2026-11-01_14-05-07',
  storagePrefix: 'upload/Осень/results/nbp-covers_2026-11-01_14-05-07',
  workflow: 'nbp-covers',
  ownerId: 'maria-id',
  ownerLogin: 'maria',
  createdAt: new Date(),
  filesCount: 0,
  totalBytes: 0,
};

describe('SaveResultFileUseCase', () => {
  const resultRuns = mock<IResultRunsRepositoryPort>();
  let storage: InMemoryFileStorage;
  let useCase: SaveResultFileUseCase;

  beforeEach(() => {
    storage = new InMemoryFileStorage();
    useCase = new SaveResultFileUseCase(resultRuns, storage);
    resultRuns.findById.mockReset().mockResolvedValue(RUN);
    resultRuns.addFile.mockReset().mockImplementation(async (runId, file) => ({
      ...file,
      id: 'file-id',
      runId,
      createdAt: new Date(),
    }));
    resultRuns.deleteFile.mockReset();
  });

  it('Должен класть результат в папку генерации рядом с фото набора, с типом по содержимому', async () => {
    await useCase.execute(RUN.id, 'm1/r1_00001_.png', PNG);

    expect(storage.objects.get(`${RUN.storagePrefix}/m1/r1_00001_.png`)).toEqual({
      data: PNG,
      contentType: 'image/png',
    });
    expect(resultRuns.addFile).toHaveBeenCalledWith(
      RUN.id,
      {
        name: 'm1/r1_00001_.png',
        storageKey: `${RUN.storagePrefix}/m1/r1_00001_.png`,
        mimeType: 'image/png',
        size: PNG.length,
      },
      40 * 1024 ** 3,
    );
  });

  it('Должен не сохранять то, что не похоже на изображение', async () => {
    await expect(useCase.execute(RUN.id, 'a.png', Buffer.from('<html>'))).rejects.toMatchObject({
      message: 'ComfyUI вернул не изображение',
    });
    expect(resultRuns.addFile).not.toHaveBeenCalled();
  });

  it('Должен объяснять, что места нет или набор удалили, пока шла генерация', async () => {
    resultRuns.addFile.mockResolvedValueOnce('storage-full');
    await expect(useCase.execute(RUN.id, 'a.png', PNG)).rejects.toMatchObject({
      message: 'Не хватает места для результата',
    });

    resultRuns.findById.mockResolvedValueOnce(null);
    await expect(useCase.execute(RUN.id, 'a.png', PNG)).rejects.toMatchObject({
      message: 'Набор для результатов удалён',
    });
    expect(storage.keys()).toEqual([]);
  });

  it('Должен убирать запись из описи, если файл не записался', async () => {
    storage.put = async () => {
      throw new Error('S3 недоступен');
    };

    await expect(useCase.execute(RUN.id, 'a.png', PNG)).rejects.toThrow('S3 недоступен');
    expect(resultRuns.deleteFile).toHaveBeenCalledWith('file-id');
  });
});
