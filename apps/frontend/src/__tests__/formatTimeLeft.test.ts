import { describe, expect, it } from 'vitest';
import { formatTimeLeft } from '~/helpers/formatTimeLeft';

describe('formatTimeLeft', () => {
  it.each([
    [5 * 60_000, '5:00'],
    [4 * 60_000 + 59_000, '4:59'],
    [61_000, '1:01'],
    [9_000, '0:09'],
    // не показываем 0:00, пока остаётся хоть доля секунды
    [400, '0:01'],
    [0, '0:00'],
    [-1_000, '0:00'],
  ])('Должен показывать %d мс как %s', (milliseconds, expected) => {
    expect(formatTimeLeft(milliseconds)).toBe(expected);
  });
});
