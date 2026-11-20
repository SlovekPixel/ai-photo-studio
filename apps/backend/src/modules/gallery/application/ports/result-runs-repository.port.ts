import type {
  NewResultFileType,
  NewResultRunType,
  NewRunInputType,
  ResultFileRecordType,
  ResultRunRecordType,
} from '~/modules/gallery/domain/types/result-run.type';

export const RESULT_RUNS_REPOSITORY_PORT = Symbol('IResultRunsRepositoryPort');

export type CreateResultRunResultType = ResultRunRecordType | 'set-not-found' | 'folder-taken';

export type AddResultFileResultType =
  ResultFileRecordType | 'run-not-found' | 'name-taken' | 'storage-full';

export type AddRunInputsResultType = 'added' | 'run-not-found' | 'storage-full';

/**
 * Опись результатов генераций в наборах. Удаляется вместе с набором (ON DELETE CASCADE),
 * файлы — вместе с его «папкой» в хранилище.
 */
export interface IResultRunsRepositoryPort {
  /** Папка генерации; folder-taken — у набора уже есть папка с таким именем. */
  create(run: NewResultRunType): Promise<CreateResultRunResultType>;
  /** Генерации набора, сохранившие хоть один результат, с их числом и объёмом; новые первыми. */
  findBySet(setId: string): Promise<ResultRunRecordType[]>;
  findById(runId: string): Promise<ResultRunRecordType | null>;
  /** Результаты по пути внутри папки (сравнение по кодам символов). */
  findFiles(runId: string): Promise<ResultFileRecordType[]>;
  findFile(runId: string, fileId: string): Promise<ResultFileRecordType | null>;
  /** Результаты по ID из любых генераций; несуществующие пропускаются. По генерации, затем по пути. */
  findFilesByIds(fileIds: readonly string[]): Promise<ResultFileRecordType[]>;
  /** Ключи изображений формы папки: они лежат не в папке набора, удалять их нужно по одному. */
  findInputKeys(runId: string): Promise<string[]>;
  /** То же для всех папок набора — когда удаляют набор. */
  findInputKeysBySet(setId: string): Promise<string[]>;
  /**
   * Записывает результат в опись одной операцией: папка существует, имя свободно
   * и общий объём хранилища (фото и результаты) не превышен.
   */
  addFile(
    runId: string,
    file: NewResultFileType,
    maxTotalBytes: number,
  ): Promise<AddResultFileResultType>;
  /** Изображения формы запуска — в опись папки одной операцией с проверкой общего места. */
  addInputs(
    runId: string,
    inputs: readonly NewRunInputType[],
    maxTotalBytes: number,
  ): Promise<AddRunInputsResultType>;
  deleteFile(fileId: string): Promise<void>;
  /** Убирает папку, в которой нет ни одного файла; false — файлы есть или её нет. */
  deleteIfEmpty(runId: string): Promise<boolean>;
  /** Папка с описью её файлов; false — её уже нет. */
  delete(runId: string): Promise<boolean>;
}
