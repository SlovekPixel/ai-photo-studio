import { z } from 'zod';

const DURATION_REGEX = /^(\d+)(ms|s|m|h|d)$/;

const UNIT_TO_MS = {
  ms: 1,
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
} as const;

/** Человекочитаемая длительность из env ('15m', '12h') → миллисекунды. */
export const durationSchema = z
  .string()
  .regex(DURATION_REGEX, 'Ожидается длительность вида 500ms, 30s, 15m, 12h или 1d')
  .transform((value) => {
    // формат уже проверен regex: '15m' → 15 и 'm'
    const unit = value.replace(/^\d+/, '') as keyof typeof UNIT_TO_MS;

    return Number.parseInt(value, 10) * UNIT_TO_MS[unit];
  });
