import { describe, expect, it } from 'vitest';
import { buildInputImageName } from '~/modules/generations/domain/rules/image-file.rule';

describe('image-file.rule', () => {
  it('Должен давать уникальное имя во входной папке ComfyUI, как Python-версия', () => {
    const name = buildInputImageName(
      'image/jpeg',
      new Date(2026, 9, 29, 9, 5, 7),
      'a1b2c3d4-0000-4000-8000-000000000000',
    );

    expect(name).toBe('input_20261029_090507_a1b2c3d4.jpg');
  });
});
