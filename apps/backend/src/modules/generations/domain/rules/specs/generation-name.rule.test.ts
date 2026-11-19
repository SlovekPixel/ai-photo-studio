import { describe, expect, it } from 'vitest';
import { toGenerationName } from '~/modules/generations/domain/rules/generation-name.rule';

describe('toGenerationName', () => {
  it('Должен называть генерацию ником, датой и временем в секундах', () => {
    const at = new Date(2026, 10, 9, 14, 5, 7);

    expect(toGenerationName('maria', at)).toBe(
      `maria_09.11.2026_${Math.floor(at.getTime() / 1000)}`,
    );
  });
});
