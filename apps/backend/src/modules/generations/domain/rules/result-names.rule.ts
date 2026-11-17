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

// имя результата NBP: <префикс>_00001_.png
const NUMBERED_NAME = /^(.*)_(\d{5})_\.png$/;

/**
 * Имя результата перезапущенной задачи — по правилам её сценария, в той же папке генерации.
 * У NBP — как SaveImageKJ: следующий номер после наибольшего у того же префикса (a_00001_.png → a_00002_.png).
 * У GPT и апскейла — номер перед расширением, как у повторов (a.jpg → a_2.jpg), а если прежний
 * результат удалили — его же имя. Имена сравниваются без учёта регистра.
 */
export const toRerunResultName = (name: string, takenNames: readonly string[]): string => {
  const taken = new Set(takenNames.map((taken) => taken.toLowerCase()));
  const isFree = (candidate: string) => !taken.has(candidate.toLowerCase());
  const prefix = NUMBERED_NAME.exec(name)?.[1];

  if (prefix !== undefined) {
    const prefixKey = prefix.toLowerCase();
    const lastCounter = Math.max(
      0,
      ...takenNames.flatMap((taken) => {
        const match = NUMBERED_NAME.exec(taken);

        return match?.[1]!.toLowerCase() === prefixKey ? [Number(match[2])] : [];
      }),
    );

    return toSaveFileName(prefix, lastCounter + 1);
  }

  const extension = extname(name);
  const stem = name.slice(0, name.length - extension.length);
  if (isFree(name)) return name;

  for (let copy = 2; ; copy++) {
    const candidate = `${stem}_${copy}${extension}`;
    if (isFree(candidate)) return candidate;
  }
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
