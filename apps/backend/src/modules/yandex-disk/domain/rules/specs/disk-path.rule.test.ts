import { describe, expect, it } from 'vitest';
import {
  commonFolder,
  createNameAllocator,
  splitResultPath,
  toDiskFolderPath,
  toDiskLayoutDate,
  toDiskFolderUrl,
  toNumberedName,
} from '~/modules/yandex-disk/domain/rules/disk-path.rule';

describe('disk-path.rule', () => {
  it('Использует дату по Москве при переходе через полночь', () => {
    expect(toDiskLayoutDate(new Date('2026-12-03T20:59:59Z'))).toBe('03-12-2026');
    expect(toDiskLayoutDate(new Date('2026-12-03T21:00:00Z'))).toBe('04-12-2026');
  });

  it('Должен класть выгрузку в ai_photo_studio и давать ссылку на папку в браузере', () => {
    const path = toDiskFolderPath('Обложки поло');

    expect(path).toBe('ai_photo_studio/Обложки поло');
    expect(toDiskFolderUrl(path)).toBe(
      'https://disk.yandex.ru/client/disk/ai_photo_studio/%D0%9E%D0%B1%D0%BB%D0%BE%D0%B6%D0%BA%D0%B8%20%D0%BF%D0%BE%D0%BB%D0%BE',
    );
    // название генерации с точками и решёткой — одна папка, а не путь и не якорь
    expect(toDiskFolderUrl('ai_photo_studio/maria_19.11.2026 #2')).toBe(
      'https://disk.yandex.ru/client/disk/ai_photo_studio/maria_19.11.2026%20%232',
    );
  });

  it('Находит ближайшую общую папку по целым компонентам пути', () => {
    expect(commonFolder(['Арт/SNK-1', 'Арт/SNK-10'])).toBe('Арт');
    expect(toDiskFolderPath(commonFolder(['Арт/Лето', 'Апскейл/Запуск']))).toBe('ai_photo_studio');
  });

  it('Должен делить путь результата на подпапку и имя', () => {
    expect(splitResultPath('a.png')).toEqual({ dir: '', base: 'a.png' });
    expect(splitResultPath('IMG_01/IMG_02_00001_.png')).toEqual({
      dir: 'IMG_01',
      base: 'IMG_02_00001_.png',
    });
  });

  it('Должен ставить номер повтора перед расширением', () => {
    expect(toNumberedName('a.png', 1)).toBe('a (1).png');
    expect(toNumberedName('кадр.final.jpg', 12)).toBe('кадр.final (12).jpg');
    expect(toNumberedName('README', 2)).toBe('README (2)');
    expect(toNumberedName('.hidden', 1)).toBe('.hidden (1)');
  });

  it('Должен брать первое свободное имя без учёта регистра', () => {
    const reserve = createNameAllocator(['A.PNG', 'a (1).png', 'b.png']);

    expect(reserve('c.png')).toBe('c.png');
    // на Windows «A.PNG» и «a.png» — один файл
    expect(reserve('a.png')).toBe('a (2).png');
    expect(reserve('b.png')).toBe('b (1).png');
  });
});
