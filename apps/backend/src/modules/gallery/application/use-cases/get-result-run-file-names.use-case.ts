import { Inject, Injectable } from '@nestjs/common';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';

/**
 * Пути результатов в папке генерации (нужен modules/generations): перезапуск задачи кладёт
 * новый результат в ту же папку под свободным именем. Папки нет — занятых имён тоже.
 */
@Injectable()
export class GetResultRunFileNamesUseCase {
  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
  ) {}

  async execute(runId: string): Promise<string[]> {
    return (await this.resultRuns.findFiles(runId)).map(({ name }) => name);
  }
}
