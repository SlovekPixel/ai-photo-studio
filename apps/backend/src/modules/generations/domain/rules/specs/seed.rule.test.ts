import { describe, expect, it } from 'vitest';
import {
  GENERATION_SEED_MAX,
  GENERATION_SEED_MIN,
  randomGenerationSeed,
} from '~/modules/generations/domain/rules/seed.rule';

describe('Seed задачи генерации', () => {
  it('Должен быть целым от 1 до 10000 и каждый раз своим', () => {
    const seeds = Array.from({ length: 2000 }, randomGenerationSeed);

    expect(GENERATION_SEED_MIN).toBe(1);
    expect(GENERATION_SEED_MAX).toBe(10_000);
    for (const seed of seeds) {
      expect(Number.isInteger(seed)).toBe(true);
      expect(seed).toBeGreaterThanOrEqual(1);
      expect(seed).toBeLessThanOrEqual(10_000);
    }
    // 2000 случайных из 10000 — почти все разные; одинаковые подряд — признак постоянного seed
    expect(new Set(seeds).size).toBeGreaterThan(1500);
  });
});
