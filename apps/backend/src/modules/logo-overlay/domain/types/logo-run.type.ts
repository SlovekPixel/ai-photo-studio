import type { ImageMimeType } from 'constants/images';
import type { LogoRunKindType } from 'types/logo-overlay';

/** Запуск «Добавления логотипа» — «архив»: фото с логотипом в logo-overlays/<ID запуска>/ бакета. */
export interface LogoRunRecordType {
  id: string;
  /** «<ник>_<дд.мм.гггг>_<время в секундах>» — им назван архив. */
  name: string;
  /** Чей запуск: видят его он и администратор. */
  ownerId: string;
  ownerLogin: string;
  /** У старых запусков до миграции используется фирменный логотип. */
  kind?: LogoRunKindType;
  storagePrefix: string;
  createdAt: Date;
  filesCount: number;
  totalBytes: number;
}

export type NewLogoRunType = Pick<
  LogoRunRecordType,
  'id' | 'name' | 'ownerId' | 'ownerLogin' | 'kind' | 'storagePrefix' | 'createdAt'
>;

/** Фото с логотипом. Исходник не хранится нигде — только результат. */
export interface LogoFileRecordType {
  id: string;
  runId: string;
  name: string;
  storageKey: string;
  mimeType: ImageMimeType;
  size: number;
  createdAt: Date;
}

export type NewLogoFileType = Pick<LogoFileRecordType, 'name' | 'storageKey' | 'mimeType' | 'size'>;
