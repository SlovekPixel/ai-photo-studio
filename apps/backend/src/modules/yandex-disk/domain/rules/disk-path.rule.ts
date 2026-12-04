import type { GenerationWorkflowName } from 'constants/generations';
import { YANDEX_DISK_ROOT_FOLDER } from 'constants/yandex-disk';

const uploadDateFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export const toDiskLayoutDate = (date: Date): string =>
  uploadDateFormatter.format(date).replaceAll('.', '-');

export const toDatedDiskFolder = (
  workflow: GenerationWorkflowName,
  date: string,
  sourceFolder?: string,
): string => {
  switch (workflow) {
    case 'nbp-funnel':
      return `Креативная воронка/${date}`;
    case 'seedvr2-upscale':
      return `Апскейл/${date}`;
    default: {
      const article = sourceFolder?.split('/').filter(Boolean).at(-1);
      return `${date}/${article || 'Без артикула'}`;
    }
  }
};

/** Папки Диска в веб-интерфейсе: откроются у того, кто вошёл в аккаунт компании. */
const YANDEX_DISK_WEB_URL = 'https://disk.yandex.ru/client/disk';

/** Папка выгрузки от корня Диска: ai_photo_studio/<папка исходника>. */
export const toDiskFolderPath = (folder: string): string =>
  folder ? `${YANDEX_DISK_ROOT_FOLDER}/${folder}` : YANDEX_DISK_ROOT_FOLDER;

/** Общая папка для ссылки в уведомлении о смешанной выгрузке. */
export const commonFolder = (folders: readonly string[]): string => {
  const parts = folders[0]?.split('/') ?? [];
  for (const folder of folders) {
    const next = folder.split('/');
    const difference = parts.findIndex((part, index) => next[index] !== part);
    if (difference >= 0) parts.length = difference;
    if (parts.length === 0) break;
  }
  return parts.join('/');
};

/** Ссылка на папку Диска в браузере. */
export const toDiskFolderUrl = (path: string): string =>
  `${YANDEX_DISK_WEB_URL}/${path.split('/').map(encodeURIComponent).join('/')}`;

/** Путь результата внутри папки генерации → подпапка и имя: «IMG_01/a.png» → «IMG_01» и «a.png». */
export const splitResultPath = (name: string): { dir: string; base: string } => {
  const slash = name.lastIndexOf('/');

  return slash === -1
    ? { dir: '', base: name }
    : { dir: name.slice(0, slash), base: name.slice(slash + 1) };
};

/** Номер повтора перед расширением, как у Проводника: «a.png», 2 → «a (2).png». */
export const toNumberedName = (name: string, number: number): string => {
  const dot = name.lastIndexOf('.');
  // «.hidden» — без расширения: точка в начале — часть имени
  const [stem, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];

  return `${stem} (${number})${extension}`;
};

/** Ключ имени в папке: Диск синхронизируется на Windows, а там «A.png» и «a.png» — один файл. */
export const toNameKey = (name: string): string => name.normalize('NFC').toLowerCase();

/** Резервирует имена для одной папки. Повторный поиск продолжается с последнего номера. */
export const createNameAllocator = (names: readonly string[]) => {
  const taken = new Set(names.map(toNameKey));
  const nextNumber = new Map<string, number>();
  return (base: string): string => {
    const key = toNameKey(base);
    let name = base;
    let number = nextNumber.get(key) ?? 1;
    while (taken.has(toNameKey(name))) name = toNumberedName(base, number++);
    nextNumber.set(key, number);
    taken.add(toNameKey(name));
    return name;
  };
};
