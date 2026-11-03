import { PassThrough, Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { ArchiveEntryType } from '~/modules/gallery/application/ports/zip-archive.port';
import { YazlZipArchiveAdapter } from '~/modules/gallery/infrastructure/adapters/yazl-zip-archive.adapter';
import { readZip } from '~/shared/test-utils/read-zip';

const MODIFIED_AT = new Date('2026-11-01T14:05:07.000Z');
const PNG = Buffer.from('png-bytes');
const JPEG = Buffer.from('jpeg-bytes, чуть длиннее');

const entry = (
  path: string,
  data: Buffer,
  open: () => Promise<Readable> = async () => Readable.from([data]),
) => ({ path, size: data.length, modifiedAt: MODIFIED_AT, open: vi.fn(open) });

/** Поток, который отдаёт часть данных и ждёт, пока его не закроют. */
const hangingStream = () => {
  const stream = new PassThrough();
  stream.write(Buffer.from('начало'));

  return stream;
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('YazlZipArchiveAdapter', () => {
  const adapter = new YazlZipArchiveAdapter();

  it('Должен собирать ZIP с путями как в папке генерации и заранее знать его точный размер', async () => {
    const archive = await adapter.create([
      entry('a.png', PNG),
      entry('Кадр 1/Кадр 1_00001_.jpg', JPEG),
    ]);

    const zip = await buffer(archive.content);
    const files = await readZip(zip);

    expect(archive.size).toBe(zip.length);
    expect(files.map(({ name, data }) => ({ name, data }))).toEqual([
      { name: 'a.png', data: PNG },
      { name: 'Кадр 1/Кадр 1_00001_.jpg', data: JPEG },
    ]);
    // время в ZIP — с точностью до секунды
    expect(files[0]!.modifiedAt.getTime()).toBe(MODIFIED_AT.getTime());
  });

  it('Должен открывать файлы по одному, когда до них доходит очередь', async () => {
    const entries = [entry('1.png', PNG), entry('2.png', PNG), entry('3.png', PNG)];

    const archive = await adapter.create(entries);

    expect(entries[0]!.open).toHaveBeenCalledOnce();
    expect(entries[1]!.open).not.toHaveBeenCalled();

    await buffer(archive.content);

    for (const { open } of entries) expect(open).toHaveBeenCalledOnce();
  });

  it('Должен отклонять сборку до ответа, если не открылся первый файл', async () => {
    const missing = new NotFoundException('Файл фото пропал из хранилища');

    await expect(
      adapter.create([entry('a.png', PNG, () => Promise.reject(missing)), entry('b.png', PNG)]),
    ).rejects.toBe(missing);
  });

  it('Должен обрывать архив, если файл посреди него не открылся', async () => {
    const archive = await adapter.create([
      entry('a.png', PNG),
      entry('b.png', PNG, () => Promise.reject(new Error('S3 недоступно'))),
    ]);

    await expect(buffer(archive.content)).rejects.toThrow('S3 недоступно');
  });

  it('Должен обрывать архив, если чтение файла оборвалось', async () => {
    const broken = new Readable({
      read() {
        this.push(Buffer.from('часть'));
        this.destroy(new Error('socket hang up'));
      },
    });

    const archive = await adapter.create([entry('a.png', PNG, async () => broken)]);

    await expect(buffer(archive.content)).rejects.toThrow('socket hang up');
  });

  it('Должен обрывать архив, если размер файла разошёлся с описью', async () => {
    const shorter: ArchiveEntryType = { ...entry('a.png', PNG), size: PNG.length + 1 };

    const archive = await adapter.create([shorter]);

    await expect(buffer(archive.content)).rejects.toThrow('unexpected number of bytes');
  });

  it('Должен закрывать читаемый файл и не открывать следующие, когда клиент ушёл', async () => {
    const reading = hangingStream();
    const next = entry('b.png', PNG);
    const archive = await adapter.create([entry('a.png', PNG, async () => reading), next]);

    archive.content.resume();
    await flush();
    archive.content.destroy();
    await flush();

    expect(reading.destroyed).toBe(true);
    expect(next.open).not.toHaveBeenCalled();
  });
});
