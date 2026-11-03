import { describe, expect, it } from 'vitest';
import { checkPhotoFile, toStoredPhotoName } from '~/modules/gallery/domain/rules/photo-file.rule';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);

describe('photo-file.rule', () => {
  it('Должен принимать фото по расширению и сигнатуре, тип — по содержимому', () => {
    expect(checkPhotoFile('Осень.JPG', JPEG)).toEqual({
      status: 'accepted',
      name: 'Осень.JPG',
      mimeType: 'image/jpeg',
    });
    // расширение от JPEG, а внутри PNG — так бывает со скачанными файлами
    expect(checkPhotoFile('photo.jpg', PNG)).toEqual({
      status: 'accepted',
      name: 'photo.jpg',
      mimeType: 'image/png',
    });
  });

  it('Должен отклонять не-фото: чужое расширение, подделку и пустой файл', () => {
    expect(checkPhotoFile('notes.txt', PNG)).toEqual({
      status: 'rejected',
      reason: 'unsupported-extension',
    });
    expect(checkPhotoFile('virus.jpg', Buffer.from('<svg onload="alert(1)">'))).toEqual({
      status: 'rejected',
      reason: 'not-an-image',
    });
    expect(checkPhotoFile('empty.png', Buffer.alloc(0))).toEqual({
      status: 'rejected',
      reason: 'empty',
    });
    // скрытый файл без имени — не фото, хоть и «.jpg»
    expect(checkPhotoFile('.jpg', JPEG)).toEqual({
      status: 'rejected',
      reason: 'unsupported-extension',
    });
  });

  it('Должен отклонять слишком длинное имя', () => {
    expect(checkPhotoFile(`${'a'.repeat(200)}.jpg`, JPEG)).toEqual({
      status: 'rejected',
      reason: 'name-too-long',
    });
  });

  it('Должен убирать из имени то, что не примет файловая система', () => {
    expect(toStoredPhotoName('a:b*c?.jpg')).toBe('a_b_c_.jpg');
    expect(toStoredPhotoName('..\\..\\evil.png')).toBe('.._.._evil.png');
    expect(toStoredPhotoName('photo.jpg. ')).toBe('photo.jpg');
    expect(toStoredPhotoName('tab\tname.png')).toBe('tab_name.png');
    expect(toStoredPhotoName('CON.jpg')).toBe('_CON.jpg');
  });

  it('Должен приводить имя к одной форме Unicode: й из macOS и из Windows — одна буква', () => {
    expect(toStoredPhotoName('й.jpg')).toBe('й.jpg');
  });
});
