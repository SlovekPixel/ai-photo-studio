import { randomInt } from 'node:crypto';

export const GENERATION_SEED_MIN = 1;
export const GENERATION_SEED_MAX = 10_000;

/**
 * Seed задачи Nano Banana, GPT и Seedream — случайный, от 1 до 10000: каждая задача и каждая перегенерация
 * дают свой вариант, даже с тем же промптом. Нигде не сохраняется. У апскейла seed постоянный — из шаблона.
 */
export const randomGenerationSeed = (): number =>
  randomInt(GENERATION_SEED_MIN, GENERATION_SEED_MAX + 1);
