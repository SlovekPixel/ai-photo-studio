import { HttpStatus } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import type { IResultRunsRepositoryPort } from '~/modules/gallery/application/ports/result-runs-repository.port';
import { PickResultRunFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-run-files.use-case';
import type {
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';
import type { ErrorWithDetails } from '~/shared/errors/error-with-details';

const RUN = {
  id: 'run-id',
  setId: 'set-id',
  filesCount: 3,
} as ResultRunRecordType;

const file = (name: string) => ({ id: `${name}-id`, name }) as ResultFileRecordType;
const FILES = [file('a.png'), file('b.png'), file('c.png')];

const caught = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error as ErrorWithDetails,
  );

describe('PickResultRunFilesUseCase', () => {
  const resultRuns = mock<IResultRunsRepositoryPort>();
  const storage = mock<IFileStoragePort>();
  const pickFiles = new PickResultRunFilesUseCase(resultRuns, storage);

  beforeEach(() => {
    mockReset(resultRuns);
    mockReset(storage);
    resultRuns.findById.mockResolvedValue(RUN);
    resultRuns.findFiles.mockResolvedValue(FILES);
    storage.isConfigured.mockResolvedValue(true);
  });

  it('Должен отдавать все результаты, если ничего не выбрано', async () => {
    await expect(pickFiles.execute('set-id', 'run-id', null)).resolves.toEqual({
      run: RUN,
      files: FILES,
      missingIds: [],
    });
  });

  it('Должен отдавать выбранные в порядке папки и называть удалённые', async () => {
    const picked = await pickFiles.execute('set-id', 'run-id', [
      'c.png-id',
      'gone-id',
      'a.png-id',
      'c.png-id',
    ]);

    expect(picked.files.map(({ name }) => name)).toEqual(['a.png', 'c.png']);
    expect(picked.missingIds).toEqual(['gone-id']);
  });

  it.each([
    ['генерации нет', null, HttpStatus.NOT_FOUND, 'Генерация не найдена в наборе'],
    [
      'генерация из другого набора',
      { ...RUN, setId: 'other' },
      HttpStatus.NOT_FOUND,
      'Генерация не найдена в наборе',
    ],
    [
      'в генерации нет результатов',
      { ...RUN, filesCount: 0 },
      HttpStatus.NOT_FOUND,
      'В этой генерации нет результатов',
    ],
  ] as const)('Должен отказывать, если %s', async (_, run, status, message) => {
    resultRuns.findById.mockResolvedValue(run);

    const error = await caught(pickFiles.execute('set-id', 'run-id', null));

    expect(error?.getStatus()).toBe(status);
    expect(error?.message).toBe(message);
  });

  it('Должен объяснять, что хранилище не настроено', async () => {
    storage.isConfigured.mockResolvedValue(false);

    const error = await caught(pickFiles.execute('set-id', 'run-id', null));

    expect(error?.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(error?.message).toBe('Хранилище S3 не настроено');
  });
});
