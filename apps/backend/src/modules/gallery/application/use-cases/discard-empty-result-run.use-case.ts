import { Inject, Injectable } from '@nestjs/common';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';

/**
 * Убирает папку генерации, в которую ничего не сохранилось (нужен modules/generations):
 * генерацию остановили до первого результата или она упала — пустых папок в наборе не остаётся.
 */
@Injectable()
export class DiscardEmptyResultRunUseCase {
  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
  ) {}

  async execute(runId: string): Promise<void> {
    await this.resultRuns.deleteIfEmpty(runId);
  }
}
