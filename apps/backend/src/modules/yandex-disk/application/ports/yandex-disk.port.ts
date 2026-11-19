export const YANDEX_DISK_PORT = Symbol('IYandexDiskPort');

export type DiskUploadResultType = 'uploaded' | 'exists';

/**
 * Яндекс Диск компании (REST API, OAuth-токен из «Настроек»). Пути — от корня Диска:
 * «ai_photo_studio/Обложки/a.png». Ошибки — DiskError с причиной; signal — остановка сервера.
 */
export interface IYandexDiskPort {
  /** Задан ли токен в «Настройках». Без него остальные методы бросают DiskError token-missing. */
  isConfigured(): Promise<boolean>;
  /** Годится ли токен — перед сохранением в «Настройках»: создаёт ai_photo_studio и читает её. Нет — DiskError. */
  verifyToken(token: string): Promise<void>;
  /** Создаёт папку, если её нет; папка над ней должна существовать. */
  createFolder(path: string, signal?: AbortSignal): Promise<void>;
  /** Имена файлов и папок внутри папки; null — папки нет. */
  listNames(path: string, signal?: AbortSignal): Promise<string[] | null>;
  /** Кладёт файл, ничего не перезаписывая: exists — имя в папке уже занято. */
  upload(path: string, content: Buffer, signal?: AbortSignal): Promise<DiskUploadResultType>;
}
