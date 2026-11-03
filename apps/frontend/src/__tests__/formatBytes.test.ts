import { describe, expect, it } from 'vitest';
import { formatBytes } from '~/helpers/formatBytes';

describe('formatBytes', () => {
  it('Должен подбирать единицу и писать дробь через запятую', () => {
    expect(formatBytes(512)).toBe('512 Б');
    expect(formatBytes(12.3 * 1024)).toBe('12,3 КБ');
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1,5 МБ');
    expect(formatBytes(10 * 1024 ** 3)).toBe('10 ГБ');
  });
});
