import type {
  LogoFileRecordType,
  LogoRunRecordType,
  NewLogoFileType,
  NewLogoRunType,
} from '~/modules/logo-overlay/domain/types/logo-run.type';

export const LOGO_RUNS_REPOSITORY_PORT = Symbol('ILogoRunsRepositoryPort');

export type AddLogoFileResultType =
  LogoFileRecordType | 'run-not-found' | 'name-taken' | 'run-full' | 'storage-full';

/** Опись запусков «Добавления логотипа» и их фото. Фото удаляются вместе с запуском (ON DELETE CASCADE). */
export interface ILogoRunsRepositoryPort {
  create(run: NewLogoRunType): Promise<LogoRunRecordType>;
  findById(runId: string): Promise<LogoRunRecordType | null>;
  /** Запуски с числом фото и объёмом, новые первыми; ownerId null — всех. */
  findAll(ownerId: string | null): Promise<LogoRunRecordType[]>;
  /** Фото запуска по имени. */
  findFiles(runId: string): Promise<LogoFileRecordType[]>;
  /**
   * Фото — в опись одной операцией: запуск есть, имя свободно, в запуске меньше maxFiles фото
   * и общий объём хранилища не превышен.
   */
  addFile(
    runId: string,
    file: NewLogoFileType,
    limits: { maxFiles: number; maxTotalBytes: number },
  ): Promise<AddLogoFileResultType>;
  deleteFiles(fileIds: readonly string[]): Promise<void>;
  /** Запуск с описью его фото; false — его уже нет. */
  delete(runId: string): Promise<boolean>;
}
