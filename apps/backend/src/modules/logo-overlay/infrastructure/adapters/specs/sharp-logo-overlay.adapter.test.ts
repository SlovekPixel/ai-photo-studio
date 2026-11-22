import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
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
  const { data, info } = await sharp(image)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)];
};

const close = (actual: number[], expected: number[], tolerance = 4) =>
  actual.every((value, index) => Math.abs(value - expected[index]!) <= tolerance);

describe('SharpLogoOverlayAdapter', () => {
  const adapter = new SharpLogoOverlayAdapter();

  it('Должен класть логотип по макету: плашка в 650 px от края, сверху 24 px, на фото 900×1200', async () => {
    const output = await adapter.apply(await photo(900, 1200, 'jpeg'), 'image/jpeg');

    expect(await sharp(output).metadata()).toMatchObject({
      format: 'jpeg',
      width: 900,
      height: 1200,
    });
    // левая часть плашки, до букв: artboard с 563 px, плашка в нём — с 87 px, по высоте — 138…267 px + 24
    expect(close(await pixel(output, 670, 230), PILL)).toBe(true);
    // левее плашки и ниже логотипа фото не тронуто
    expect(close(await pixel(output, 640, 230), [255, 255, 255])).toBe(true);
    expect(close(await pixel(output, 700, 600), [255, 255, 255])).toBe(true);
  }, 30_000);

  it('Должен масштабировать логотип от высоты фото', async () => {
    const output = await adapter.apply(await photo(1800, 2400, 'png'), 'image/png');

    expect(await sharp(output).metadata()).toMatchObject({
      format: 'png',
      width: 1800,
      height: 2400,
    });
    // всё вдвое: плашка с 1300 px по x, по y — 48 + 277…533
    expect(close(await pixel(output, 1340, 460), PILL)).toBe(true);
    expect(close(await pixel(output, 1280, 460), [255, 255, 255])).toBe(true);
  }, 30_000);

  it('Должен обрезать логотип по краю фото и не трогать фото, на которое он не попал', async () => {
    const wide = await adapter.apply(await photo(700, 1200, 'webp'), 'image/webp');
    expect(await sharp(wide).metadata()).toMatchObject({
      format: 'webp',
      width: 700,
      height: 1200,
    });
    expect(close(await pixel(wide, 670, 230), PILL, 8)).toBe(true);
    expect(close(await pixel(wide, 699, 1000), [255, 255, 255], 8)).toBe(true);

    // логотип начинается правее фото — фото просто перекодировано
    const narrow = await adapter.apply(await photo(300, 1200, 'png'), 'image/png');
    expect(await sharp(narrow).metadata()).toMatchObject({ width: 300, height: 1200 });
    expect(close(await pixel(narrow, 299, 230), [255, 255, 255])).toBe(true);
  }, 30_000);

  it('Должен сохранять формат, заданный расширением, а не тот, что был внутри', async () => {
    const output = await adapter.apply(await photo(90, 120, 'png'), 'image/jpeg');

    expect((await sharp(output).metadata()).format).toBe('jpeg');
  });

  it('Должен отказывать, если это не изображение', async () => {
    await expect(adapter.apply(Buffer.from('не фото'), 'image/png')).rejects.toThrow();
  });
});
