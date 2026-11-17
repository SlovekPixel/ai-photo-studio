import { describe, expect, it } from 'vitest';
import {
  toNumberedResultNames,
  toRerunResultName,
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

  describe('Имя результата перезапущенной задачи', () => {
    it('Должен у NBP брать номер после наибольшего у того же префикса, как SaveImageKJ', () => {
      expect(
        toRerunResultName('a_00001_.png', ['a_00001_.png', 'a_00002_.png', 'b_00007_.png']),
      ).toBe('a_00003_.png');
      expect(toRerunResultName('m1/r1_00001_.png', ['m1/r1_00001_.png'])).toBe('m1/r1_00002_.png');
      // удалённый второй результат воронки свой номер не отдаёт
      expect(
        toRerunResultName('funnel_00003_.png', ['FUNNEL_00001_.png', 'funnel_00003_.png']),
      ).toBe('funnel_00004_.png');
    });

    it('Должен у GPT и апскейла ставить номер перед расширением, как у повторов', () => {
      expect(toRerunResultName('a.jpg', ['a.jpg'])).toBe('a_2.jpg');
      expect(toRerunResultName('m1/a.jpg', ['m1/a.jpg', 'M1/A_2.JPG'])).toBe('m1/a_3.jpg');
    });

    it('Должен занимать прежнее имя, если прежний результат удалили', () => {
      expect(toRerunResultName('a.jpg', ['b.jpg'])).toBe('a.jpg');
      expect(toRerunResultName('a_00001_.png', ['b_00001_.png'])).toBe('a_00001_.png');
    });
  });
});
