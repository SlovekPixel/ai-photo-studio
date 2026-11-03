import { describe, expect, it } from 'vitest';
import { toFolderSelection, toUploadBatches } from '../_helpers/folderSelection';

const MB = 1024 * 1024;

/** Файл, выбранный через <input webkitdirectory>: путь от выбранной папки и размер. */
const fileAt = (path: string, size = 10) => {
  const file = new File(['x'], path.split('/').at(-1)!);
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  Object.defineProperty(file, 'size', { value: size });

  return file;
};

describe('toFolderSelection', () => {
  it('Должен брать фото из самой папки по имени, а остальное — пропускать с причиной', () => {
    const selection = toFolderSelection([
      fileAt('Осень/b.JPG', 20),
      fileAt('Осень/a.png', 10),
      fileAt('Осень/notes.txt'),
      fileAt('Осень/empty.webp', 0),
      fileAt('Осень/huge.jpg', 31 * MB),
      fileAt('Осень/sub/c.jpg'),
      fileAt('Осень/sub/deeper/d.jpg'),
      fileAt('Осень/.DS_Store'),
      fileAt('Осень/Thumbs.db'),
    ]);

    expect(selection.folderName).toBe('Осень');
    expect(selection.files.map(({ name }) => name)).toEqual(['a.png', 'b.JPG']);
    expect(selection.totalBytes).toBe(30);
    expect(selection.nestedCount).toBe(2);
    expect(selection.skipped).toEqual([
      { name: 'notes.txt', reason: 'не PNG, JPEG или WebP' },
      { name: 'empty.webp', reason: 'пустой файл' },
      { name: 'huge.jpg', reason: 'больше 30 МБ' },
    ]);
  });

  it('Должен считать файл без пути лежащим в самой папке', () => {
    const selection = toFolderSelection([new File(['x'], 'a.jpg')]);

    expect(selection.folderName).toBe('');
    expect(selection.files.map(({ name }) => name)).toEqual(['a.jpg']);
  });
});

describe('toUploadBatches', () => {
  it('Должен резать на части не больше 20 файлов и 64 МБ, а одно большое фото — отдельной частью', () => {
    const small = Array.from({ length: 45 }, (_, index) => fileAt(`p/${index}.jpg`, 1));
    expect(toUploadBatches(small).map((batch) => batch.length)).toEqual([20, 20, 5]);

    const big = [30, 30, 30, 1].map((size, index) => fileAt(`p/${index}.jpg`, size * MB));
    expect(toUploadBatches(big).map((batch) => batch.length)).toEqual([2, 2]);
  });
});
