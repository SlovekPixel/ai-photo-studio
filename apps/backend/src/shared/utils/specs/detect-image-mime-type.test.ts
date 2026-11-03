import { describe, expect, it } from 'vitest';
import { detectImageMimeType } from '~/shared/utils/detect-image-mime-type';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 ')]);

describe('detectImageMimeType', () => {
  it('Должен определять тип загруженного файла по сигнатуре, а не по имени', () => {
    expect(detectImageMimeType(PNG)).toBe('image/png');
    expect(detectImageMimeType(JPEG)).toBe('image/jpeg');
    expect(detectImageMimeType(WEBP)).toBe('image/webp');
    expect(detectImageMimeType(Buffer.from('<svg onload="alert(1)">'))).toBeNull();
    expect(detectImageMimeType(Buffer.alloc(0))).toBeNull();
  });
});
