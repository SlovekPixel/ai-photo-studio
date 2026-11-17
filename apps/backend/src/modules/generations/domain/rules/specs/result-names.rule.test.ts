import { describe, expect, it } from 'vitest';
import {
  toEditResultName,
  toNumberedResultNames,
  toUniqueResultNames,
} from '~/modules/generations/domain/rules/result-names.rule';

describe('result-names.rule', () => {
  it('Должен нумеровать результаты NBP по префиксу, как SaveImageKJ в новой папке', () => {
    expect(toNumberedResultNames(['funnel', 'funnel', 'IMG_1/ref', 'img_1/REF'])).toEqual([
      'funnel_00001_.png',
      'funnel_00002_.png',
      'IMG_1/ref_00001_.png',
      'img_1/REF_00002_.png',
    ]);
  });

  it('Должен оставлять имена исходников и нумеровать только повторы', () => {
    expect(toUniqueResultNames(['a.jpg', 'b.png', 'A.JPG', 'a.jpg', 'x/a.jpg'])).toEqual([
      'a.jpg',
      'b.png',
      'A_2.JPG',
      'a_3.jpg',
      'x/a.jpg',
    ]);
  });

  describe('Имя правки', () => {
    it('Должен класть правку рядом с исходным, в той же подпапке и в PNG', () => {
      expect(toEditResultName('IMG_01_00001_.png', [])).toBe('IMG_01_00001_edit1.png');
      expect(toEditResultName('IMG_01.jpg', [])).toBe('IMG_01_edit1.png');
      expect(toEditResultName('m1/r1_00001_.png', [])).toBe('m1/r1_00001_edit1.png');
    });

    it('Должен брать первый свободный номер без учёта регистра, а правку правки — по тому же результату', () => {
      const taken = ['a_00001_.png', 'A_00001_EDIT1.png', 'a_00001_edit3.png'];

      expect(toEditResultName('a_00001_.png', taken)).toBe('a_00001_edit2.png');
      expect(toEditResultName('a_00001_edit3.png', [...taken, 'a_00001_edit2.png'])).toBe(
        'a_00001_edit4.png',
      );
    });

    it('Должен ставить правку сразу за исходным при сортировке по кодам символов', () => {
      const names = ['a_00001_.png', 'a_00002_.png', toEditResultName('a_00001_.png', [])];

      expect(names.sort()).toEqual(['a_00001_.png', 'a_00001_edit1.png', 'a_00002_.png']);
    });
  });
});
