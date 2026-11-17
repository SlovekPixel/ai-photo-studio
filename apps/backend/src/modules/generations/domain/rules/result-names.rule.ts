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

// номер правки у имени, которое уже правили: IMG_01_00001_edit2
const EDIT_SUFFIX = /_edit\d+$/i;

/**
 * Имя правки — рядом с исходным результатом в той же папке и сразу за ним по порядку:
 * IMG_01_00001_.png → IMG_01_00001_edit1.png, IMG_01.jpg → IMG_01_edit1.png. Правка правки
 * получает следующий номер того же результата. Номер — первый свободный без учёта регистра.
 * Comfy сохраняет результат в PNG — отсюда расширение.
 */
export const toEditResultName = (name: string, takenNames: readonly string[]): string => {
  const base = name
    .slice(0, name.length - extname(name).length)
    .replace(EDIT_SUFFIX, '')
    .replace(/_+$/, '');
  const taken = new Set(takenNames.map((taken) => taken.toLowerCase()));

  for (let number = 1; ; number++) {
    const candidate = `${base}_edit${number}.png`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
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
