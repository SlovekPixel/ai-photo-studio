import { extname } from 'node:path';

/** Имя результата SaveImageKJ: <префикс>_00001_.png. */
export const toSaveFileName = (prefix: string, counter: number): string =>
  `${prefix}_${String(counter).padStart(5, '0')}_.png`;

/**
 * Имена результатов NBP — как SaveImageKJ в новой папке: у каждого префикса свой счётчик с 1.
 * Префиксы сравниваются без учёта регистра: «A» и «a» — одна серия, как файлы на Windows.
 */
export const toNumberedResultNames = (prefixes: readonly string[]): string[] => {
  const counters = new Map<string, number>();

  return prefixes.map((prefix) => {
    const key = prefix.toLowerCase();
    const counter = (counters.get(key) ?? 0) + 1;
    counters.set(key, counter);

    return toSaveFileName(prefix, counter);
  });
};

/**
 * Имена результатов GPT и SeedVR2 — под именем исходника. Повтор (без учёта регистра)
 * получает номер перед расширением: a.jpg, a_2.jpg — иначе второй результат затёр бы первый.
 */
export const toUniqueResultNames = (names: readonly string[]): string[] => {
  const taken = new Set<string>();

  return names.map((name) => {
    const extension = extname(name);
    const stem = name.slice(0, name.length - extension.length);
    let candidate = name;

    for (let copy = 2; taken.has(candidate.toLowerCase()); copy++)
      candidate = `${stem}_${copy}${extension}`;
    taken.add(candidate.toLowerCase());

    return candidate;
  });
};
