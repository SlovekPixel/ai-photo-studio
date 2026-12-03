import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { LogoPhotoResolutionError } from '~/modules/logo-overlay/domain/errors/logo-photo-resolution.error';
import { SharpLogoOverlayAdapter } from '~/modules/logo-overlay/infrastructure/adapters/sharp-logo-overlay.adapter';

/** Бежевая плашка логотипа — #F0EBDE. */
const PILL = [240, 235, 222];
const WHITE = { r: 255, g: 255, b: 255 };

const photo = (width: number, height: number, format: 'jpeg' | 'png' | 'webp') =>
  sharp({ create: { width, height, channels: 3, background: WHITE } })
    .toFormat(format)
    .toBuffer();

/** Цвет пикселя (RGB) результата. */
const pixel = async (image: Buffer, x: number, y: number) => {
  const data = await sharp(image)
    .extract({ left: x, top: y, width: 1, height: 1 })
    .removeAlpha()
    .raw()
    .toBuffer();

  return [...data];
};

const close = (actual: number[], expected: number[], tolerance = 4) =>
  actual.every((value, index) => Math.abs(value - expected[index]!) <= tolerance);

describe('SharpLogoOverlayAdapter', () => {
  const adapter = new SharpLogoOverlayAdapter();

  it('Должен класть логотип по макету на фото 1800×2400', async () => {
    const output = await adapter.apply(await photo(1800, 2400, 'jpeg'), 'image/jpeg');

    expect(await sharp(output).metadata()).toMatchObject({
      format: 'jpeg',
      width: 1800,
      height: 2400,
    });
    expect(close(await pixel(output, 1340, 460), PILL)).toBe(true);
    // левее плашки и ниже логотипа фото не тронуто
    expect(close(await pixel(output, 1280, 460), [255, 255, 255])).toBe(true);
    expect(close(await pixel(output, 1400, 1200), [255, 255, 255])).toBe(true);
  }, 30_000);

  it('Должен масштабировать логотип от высоты фото', async () => {
    const output = await adapter.apply(await photo(2250, 3000, 'png'), 'image/png');

    expect(await sharp(output).metadata()).toMatchObject({
      format: 'png',
      width: 2250,
      height: 3000,
    });
    expect(close(await pixel(output, 1675, 575), PILL)).toBe(true);
    expect(close(await pixel(output, 1600, 575), [255, 255, 255])).toBe(true);
  }, 30_000);

  it('Должен обрезать логотип по краю фото и не трогать фото, на которое он не попал', async () => {
    const wide = await adapter.apply(await photo(1800, 3000, 'webp'), 'image/webp');
    expect(await sharp(wide).metadata()).toMatchObject({
      format: 'webp',
      width: 1800,
      height: 3000,
    });
    expect(close(await pixel(wide, 1675, 575), PILL, 8)).toBe(true);
    expect(close(await pixel(wide, 1799, 2500), [255, 255, 255], 8)).toBe(true);

    // логотип начинается правее фото — фото просто перекодировано
    const narrow = await adapter.apply(await photo(1800, 3840, 'png'), 'image/png');
    expect(await sharp(narrow).metadata()).toMatchObject({ width: 1800, height: 3840 });
    expect(close(await pixel(narrow, 1799, 736), [255, 255, 255])).toBe(true);
  }, 30_000);

  it('Должен сохранять формат, заданный расширением, а не тот, что был внутри', async () => {
    const output = await adapter.apply(await photo(1800, 2400, 'png'), 'image/jpeg');

    expect((await sharp(output).metadata()).format).toBe('jpeg');
  });

  it.each([
    [1799, 2400],
    [1800, 2399],
  ])('Должен отклонять фото %i×%i', async (width, height) => {
    await expect(
      adapter.apply(await photo(width, height, 'png'), 'image/png'),
    ).rejects.toBeInstanceOf(LogoPhotoResolutionError);
  });

  it('Должен проверять и сохранять размер с учётом ориентации EXIF', async () => {
    const rotated = await sharp({
      create: { width: 2400, height: 1800, channels: 3, background: WHITE },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const output = await adapter.apply(rotated, 'image/jpeg');
    expect(await sharp(output).metadata()).toMatchObject({ width: 1800, height: 2400 });
  });

  it('Должен отказывать, если это не изображение', async () => {
    await expect(adapter.apply(Buffer.from('не фото'), 'image/png')).rejects.toThrow();
  });
});
