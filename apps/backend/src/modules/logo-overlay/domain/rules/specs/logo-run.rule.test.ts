import { roundLikePython, toLogoPlacement } from 'constants/logo-overlay';
import { describe, expect, it } from 'vitest';
import {
  canSeeLogoRun,
  toLogoNameKey,
  toLogoOutputMimeType,
  toLogoRunPrefix,
  toNumberedFileName,
} from '~/modules/logo-overlay/domain/rules/logo-run.rule';

describe('Раскладка логотипа', () => {
  it('Должна на эталонном фото высотой 1200 совпадать с макетом', () => {
    // плашка — в 650 px от края, artboard левее на её отступ в SVG: round(650 − 87.3281) = 563
    expect(toLogoPlacement(1200)).toEqual({
      width: 484,
      height: 415,
      top: 24,
      left: 563,
      pillLeft: 650,
    });
  });

  it('Должна масштабироваться от высоты фото, как в app/images.py', () => {
    expect(toLogoPlacement(1000)).toEqual({
      width: 403,
      height: 346,
      top: 20,
      left: 469,
      pillLeft: 542,
    });
    expect(toLogoPlacement(2400)).toMatchObject({ width: 968, height: 831, top: 48, left: 1125 });
  });

  it('Должна на крошечном фото оставлять логотип хотя бы в пиксель', () => {
    expect(toLogoPlacement(1)).toMatchObject({ width: 1, height: 1, top: 0, left: 0 });
  });

  it('Должна округлять ровно .5 к чётному — как round() в Python', () => {
    expect([0.5, 1.5, 2.5, 3.5, 2.4, 2.6].map(roundLikePython)).toEqual([0, 2, 2, 4, 2, 3]);
    // 24 · 25/1200 = 0.5 → 0, 24 · 75/1200 = 1.5 → 2
    expect(toLogoPlacement(25).top).toBe(0);
    expect(toLogoPlacement(75).top).toBe(2);
  });
});

describe('Правила запуска «Добавления логотипа»', () => {
  it('Должен класть фото запуска в свою папку под logo-overlays', () => {
    expect(toLogoRunPrefix('run-id')).toBe('logo-overlays/run-id');
  });

  it('Должен показывать запуск автору и администратору, остальным — нет', () => {
    const run = { ownerId: 'maria-id' };

    expect(canSeeLogoRun({ id: 'maria-id', login: 'maria', isAdmin: false }, run)).toBe(true);
    expect(canSeeLogoRun({ id: 'admin', login: 'admin', isAdmin: true }, run)).toBe(true);
    expect(canSeeLogoRun({ id: 'ivan-id', login: 'ivan', isAdmin: false }, run)).toBe(false);
  });

  it('Должен нумеровать повтор имени перед расширением, как приложение', () => {
    expect(toNumberedFileName('a.png', 2)).toBe('a_2.png');
    expect(toNumberedFileName('Фото 1.JPG', 3)).toBe('Фото 1_3.JPG');
    expect(toNumberedFileName('без расширения', 2)).toBe('без расширения_2');
  });

  it('Должен сравнивать имена без учёта регистра', () => {
    expect(toLogoNameKey('A.PNG')).toBe(toLogoNameKey('a.png'));
  });

  it('Должен выбирать формат результата по расширению', () => {
    expect(toLogoOutputMimeType('a.JPG')).toBe('image/jpeg');
    expect(toLogoOutputMimeType('a.jpeg')).toBe('image/jpeg');
    expect(toLogoOutputMimeType('a.webp')).toBe('image/webp');
    expect(toLogoOutputMimeType('a.png')).toBe('image/png');
  });
});
