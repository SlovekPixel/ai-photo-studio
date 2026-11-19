import { YANDEX_DISK_ROOT_FOLDER } from 'constants/yandex-disk';

/** Папки Диска в веб-интерфейсе: откроются у того, кто вошёл в аккаунт компании. */
const YANDEX_DISK_WEB_URL = 'https://disk.yandex.ru/client/disk';

/** Папка выгрузки от корня Диска: ai_photo_studio/<папка с сайта>. */
export const toDiskFolderPath = (folder: string): string => `${YANDEX_DISK_ROOT_FOLDER}/${folder}`;

/** Ссылка на папку Диска в браузере. */
export const toDiskFolderUrl = (path: string): string =>
  `${YANDEX_DISK_WEB_URL}/${path.split('/').map(encodeURIComponent).join('/')}`;

/** Папки, которые нужны пути, — от верхней: «a/b/c» → «a», «a/b», «a/b/c». */
export const toFolderChain = (path: string): string[] =>
  path.split('/').map((_, index, segments) => segments.slice(0, index + 1).join('/'));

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

/** Первое свободное имя: само или с номером повтора — «a (1).png», «a (2).png»… taken — ключи toNameKey. */
export const pickFreeName = (name: string, taken: ReadonlySet<string>): string => {
  if (!taken.has(toNameKey(name))) return name;

  for (let number = 1; ; number++) {
    const numbered = toNumberedName(name, number);
    if (!taken.has(toNameKey(numbered))) return numbered;
  }
};
