import { Readable } from 'node:stream';
import { HttpStatus } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import type { IArchiveTicketsStorePort } from '~/modules/gallery/application/ports/archive-tickets-store.port';
import type { IPhotoSetsRepositoryPort } from '~/modules/gallery/application/ports/photo-sets-repository.port';
import type { IResultRunsRepositoryPort } from '~/modules/gallery/application/ports/result-runs-repository.port';
import type {
  ArchiveEntryType,
  IZipArchivePort,
} from '~/modules/gallery/application/ports/zip-archive.port';
import { CreateResultRunArchiveTicketUseCase } from '~/modules/gallery/application/use-cases/create-result-run-archive-ticket.use-case';
import { GetResultRunArchiveUseCase } from '~/modules/gallery/application/use-cases/get-result-run-archive.use-case';
import { PickResultRunFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-run-files.use-case';
import type { PhotoSetRecordType } from '~/modules/gallery/domain/types/photo-set.type';
import type {
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';
import type { ErrorWithDetails } from '~/shared/errors/error-with-details';

const NOW = new Date('2026-11-02T12:00:00.000Z');
const MARIA = { id: 'maria-id', login: 'maria', isAdmin: false };

const SET: PhotoSetRecordType = {
  id: 'set-id',
  name: 'Осень',
  section: 'product',
  categoryId: 'category-id',
  categoryName: 'Джинсы',
  wbFolder: null,
  ownerId: 'ivan-id',
  ownerLogin: 'ivan',
  storagePrefix: 'upload/Осень',
  createdAt: NOW,
  photosCount: 1,
  totalBytes: 10,
  runsCount: 1,
};

const RUN: ResultRunRecordType = {
  id: 'run-id',
  name: 'тест гипотезы 1',
  setId: SET.id,
  folder: 'gpt-covers_2026-11-01_14-05-07',
  storagePrefix: 'upload/Осень/results/gpt-covers_2026-11-01_14-05-07',
  workflow: 'gpt-covers',
  ownerId: 'ivan-id',
  ownerLogin: 'ivan',
  createdAt: NOW,
  filesCount: 2,
  totalBytes: 30,
};

const resultFile = (name: string, size: number): ResultFileRecordType => ({
  id: `${name}-id`,
  runId: RUN.id,
  name,
  storageKey: `${RUN.storagePrefix}/${name}`,
  mimeType: 'image/png',
  size,
  createdAt: new Date('2026-11-01T14:06:00.000Z'),
});

const GRANT = {
  scope: 'run' as const,
  setId: SET.id,
  runId: RUN.id,
  login: 'maria',
  fileIds: null as string[] | null,
};

const caught = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error as ErrorWithDetails,
  );

describe('Архив результатов генерации', () => {
  const resultRuns = mock<IResultRunsRepositoryPort>();
  const photoSets = mock<IPhotoSetsRepositoryPort>();
  const storage = mock<IFileStoragePort>();
  const tickets = mock<IArchiveTicketsStorePort>();
  const zip = mock<IZipArchivePort>();

  beforeEach(() => {
    for (const port of [resultRuns, photoSets, storage, tickets, zip]) mockReset(port);
    vi.useFakeTimers({ now: NOW });
    resultRuns.findById.mockResolvedValue(RUN);
    resultRuns.findFiles.mockResolvedValue([]);
    storage.isConfigured.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('CreateResultRunArchiveTicketUseCase', () => {
    const createTicket = new CreateResultRunArchiveTicketUseCase(
      new PickResultRunFilesUseCase(resultRuns, storage),
      tickets,
    );

    it('Должен выдавать одноразовый пропуск на минуту и запоминать, кто его взял', async () => {
      const result = await createTicket.execute(SET.id, RUN.id, null, MARIA);

      expect(result.ticket).toMatch(/^[\w-]{43}$/);
      expect(result.expiresAt).toBe(new Date(NOW.getTime() + 60_000).toISOString());
      expect(tickets.save).toHaveBeenCalledWith(
        result.ticket,
        GRANT,
        new Date(NOW.getTime() + 60_000),
      );
    });

    it('Должен запоминать выбранные результаты — без повторов', async () => {
      resultRuns.findFiles.mockResolvedValue([resultFile('a.png', 10), resultFile('b.png', 20)]);

      const result = await createTicket.execute(SET.id, RUN.id, ['b.png-id', 'b.png-id'], MARIA);

      expect(tickets.save).toHaveBeenCalledWith(
        result.ticket,
        { ...GRANT, fileIds: ['b.png-id'] },
        expect.any(Date),
      );
    });

    it('Должен отвечать 404, если выбранного результата в генерации нет', async () => {
      resultRuns.findFiles.mockResolvedValue([resultFile('a.png', 10)]);

      const error = await caught(createTicket.execute(SET.id, RUN.id, ['gone-id'], MARIA));

      expect(error?.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(error?.message).toBe('Результат не найден');
      expect(tickets.save).not.toHaveBeenCalled();
    });

    it('Должен выдавать разные пропуска на каждый запрос', async () => {
      const first = await createTicket.execute(SET.id, RUN.id, null, MARIA);
      const second = await createTicket.execute(SET.id, RUN.id, null, MARIA);

      expect(first.ticket).not.toBe(second.ticket);
    });

    it.each([
      ['генерации нет', null, 'Генерация не найдена в наборе'],
      [
        'генерация из другого набора',
        { ...RUN, setId: 'other-set' },
        'Генерация не найдена в наборе',
      ],
      [
        'у генерации нет результатов',
        { ...RUN, filesCount: 0 },
        'В этой генерации нет результатов',
      ],
    ] as const)('Должен отвечать 404, если %s', async (_, run, message) => {
      resultRuns.findById.mockResolvedValue(run);

      const error = await caught(createTicket.execute(SET.id, RUN.id, null, MARIA));

      expect(error?.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(error?.message).toBe(message);
      expect(tickets.save).not.toHaveBeenCalled();
    });

    it('Должен сразу объяснять, что хранилище не настроено, а не обрывать скачивание', async () => {
      storage.isConfigured.mockResolvedValue(false);

      const error = await caught(createTicket.execute(SET.id, RUN.id, null, MARIA));

      expect(error?.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
      expect(error?.message).toBe('Хранилище S3 не настроено');
      expect(tickets.save).not.toHaveBeenCalled();
    });
  });

  describe('GetResultRunArchiveUseCase', () => {
    const getArchive = new GetResultRunArchiveUseCase(tickets, photoSets, resultRuns, storage, zip);
    const files = [resultFile('a.png', 10), resultFile('Кадр 1/Кадр 1_00001_.png', 20)];
    const content = Readable.from([]);

    beforeEach(() => {
      tickets.consume.mockResolvedValue(GRANT);
      photoSets.findById.mockResolvedValue(SET);
      resultRuns.findFiles.mockResolvedValue(files);
      zip.create.mockResolvedValue({ content, size: 1234 });
    });

    it('Должен собирать архив из результатов с путями как в папке генерации', async () => {
      const archive = await getArchive.execute(SET.id, RUN.id, 'ticket');

      expect(tickets.consume).toHaveBeenCalledWith('ticket');
      expect(archive).toEqual({
        file: {
          // архив назван по названию генерации
          name: 'тест гипотезы 1.zip',
          mimeType: 'application/zip',
          size: 1234,
        },
        content,
        setName: 'Осень',
        folder: RUN.folder,
        filesCount: 2,
        downloadedBy: 'maria',
      });
      const entries = zip.create.mock.calls[0]![0];
      expect(entries.map(({ path, size, modifiedAt }) => ({ path, size, modifiedAt }))).toEqual(
        files.map(({ name, size, createdAt }) => ({ path: name, size, modifiedAt: createdAt })),
      );
    });

    it('Должен класть в архив только выбранные результаты', async () => {
      tickets.consume.mockResolvedValue({ ...GRANT, fileIds: [files[1]!.id] });

      const archive = await getArchive.execute(SET.id, RUN.id, 'ticket');

      expect(archive.filesCount).toBe(1);
      expect(zip.create.mock.calls[0]![0].map(({ path }) => path)).toEqual([files[1]!.name]);
    });

    it('Должен отвечать 404, если выбранные результаты удалили, пока пропуск шёл до браузера', async () => {
      tickets.consume.mockResolvedValue({ ...GRANT, fileIds: ['gone-id'] });

      const error = await caught(getArchive.execute(SET.id, RUN.id, 'ticket'));

      expect(error?.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(zip.create).not.toHaveBeenCalled();
    });

    it.each([
      [
        'без названия — по набору и папке генерации',
        null,
        'Осень_gpt-covers_2026-11-01_14-05-07.zip',
      ],
      ['с недопустимыми в имени файла символами', 'тест: 1/2?', 'тест_ 1_2_.zip'],
    ])('Должен называть архив %s', async (_, name, fileName) => {
      resultRuns.findById.mockResolvedValue({ ...RUN, name });

      const archive = await getArchive.execute(SET.id, RUN.id, 'ticket');

      expect(archive.file.name).toBe(fileName);
    });

    it('Должен читать файл из хранилища, только когда до него дошла очередь', async () => {
      const stream = Readable.from([Buffer.from('png')]);
      storage.read.mockResolvedValue(stream);

      await getArchive.execute(SET.id, RUN.id, 'ticket');
      expect(storage.read).not.toHaveBeenCalled();

      const entry: ArchiveEntryType = zip.create.mock.calls[0]![0][1]!;
      await expect(entry.open()).resolves.toBe(stream);
      expect(storage.read).toHaveBeenCalledWith(files[1]!.storageKey);
    });

    it('Должен объяснять, что файл пропал из хранилища', async () => {
      storage.read.mockResolvedValue(null);
      await getArchive.execute(SET.id, RUN.id, 'ticket');

      const error = await caught(zip.create.mock.calls[0]![0][0]!.open());

      expect(error?.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(error?.message).toBe('Файл фото пропал из хранилища');
    });

    it.each([
      ['пропуска нет, он истёк или уже использован', null],
      ['пропуск на другую генерацию', { ...GRANT, runId: 'other-run' }],
      ['пропуск на генерацию другого набора', { ...GRANT, setId: 'other-set' }],
    ] as const)('Должен отвечать 404, если %s', async (_, grant) => {
      tickets.consume.mockResolvedValue(grant);

      const error = await caught(getArchive.execute(SET.id, RUN.id, 'ticket'));

      expect(error?.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(error?.message).toBe('Ссылка на скачивание недействительна');
      expect(zip.create).not.toHaveBeenCalled();
    });

    it.each([
      ['набор удалили', () => photoSets.findById.mockResolvedValue(null)],
      ['генерацию удалили', () => resultRuns.findById.mockResolvedValue(null)],
    ])('Должен отвечать 404, если, пока пропуск шёл до браузера, %s', async (_, arrange) => {
      arrange();

      const error = await caught(getArchive.execute(SET.id, RUN.id, 'ticket'));

      expect(error?.getStatus()).toBe(HttpStatus.NOT_FOUND);
      expect(error?.message).toBe('Генерация не найдена в наборе');
      expect(zip.create).not.toHaveBeenCalled();
    });
  });
});
