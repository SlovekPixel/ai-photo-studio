import { describe, expect, it } from 'vitest';
import {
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
});
