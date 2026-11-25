import { LOGO_PHOTO_MAX_SIZE_BYTES } from 'constants/logo-overlay';
import { describe, expect, it } from 'vitest';
import {
  describeLogoSelection,
  logoSelectionError,
  toLogoBatches,
  toLogoSelection,
} from '../_helpers/logoSelection';

const fileAt = (path: string, size = 10) => {
  const file = new File([new Uint8Array(size)], path.split('/').at(-1)!);
  Object.defineProperty(file, 'webkitRelativePath', { value: path });

  return file;
};

describe('Выбор фото для добавления логотипа', () => {
  it('Должна брать картинки и из вложенных папок, по пути', () => {
    const folder = toLogoSelection([
      fileAt('Осень/b.jpg'),
      fileAt('Осень/Подпапка/a.png'),
      fileAt('Осень/a.webp'),
      fileAt('Осень/notes.txt'),
      fileAt('Осень/Thumbs.db'),
      fileAt('Осень/.DS_Store'),
    ]);

    expect(folder.files.map(({ webkitRelativePath }) => webkitRelativePath)).toEqual([
      'Осень/a.webp',
      'Осень/b.jpg',
      'Осень/Подпапка/a.png',
    ]);
    // служебные файлы не считаются
    expect(folder.nonImages).toBe(1);
    expect(describeLogoSelection(folder)).toBe('Выбрано фото: 3 (пропущено не-картинок: 1)');
  });

  it('Должна отсеивать пустые и больше 10 МБ — с причиной', () => {
    const folder = toLogoSelection([
      fileAt('Осень/a.jpg'),
      fileAt('Осень/empty.jpg', 0),
      fileAt('Осень/big.jpg', LOGO_PHOTO_MAX_SIZE_BYTES + 1),
    ]);

    expect(folder.files).toHaveLength(1);
    expect(folder.skipped).toEqual([
      { name: 'empty.jpg', reason: 'Пустой файл' },
      { name: 'big.jpg', reason: 'Больше 10 МБ' },
    ]);
    expect(describeLogoSelection(folder)).toBe('Выбрано фото: 1 (больше 10 МБ или пустых: 2)');
  });

  it('Должна говорить, что подходящих картинок нет, как приложение', () => {
    expect(describeLogoSelection(toLogoSelection([fileAt('Осень/notes.txt')]))).toBe(
      'Среди выбранных файлов нет подходящих изображений (JPG/PNG/WEBP)',
    );
  });

  it('Должна не пускать больше 200 фото за раз', () => {
    const files = Array.from({ length: 201 }, (_, index) => fileAt(`Осень/${index}.jpg`));

    expect(logoSelectionError(toLogoSelection(files))).toBe(
      'За раз — не больше 200 фото. Выбрано: 201',
    );
    expect(logoSelectionError(toLogoSelection(files.slice(1)))).toBeNull();
  });

  it('Должна отправлять фото частями по 5', () => {
    const files = Array.from({ length: 12 }, (_, index) => fileAt(`Осень/${index}.jpg`));

    expect(toLogoBatches(files).map((batch) => batch.length)).toEqual([5, 5, 2]);
  });
});
