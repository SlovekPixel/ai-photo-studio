import { Inject, Injectable } from '@nestjs/common';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import { GenerationRunnerService } from '~/modules/generations/application/services/generation-runner.service';

/**
 * Останавливает генерации пользователя: из очереди снимает, идущую — мягко. Нужен modules/users:
 * заблокированный или удалённый пользователь не должен дальше тратить кредиты.
 */
@Injectable()
export class StopOwnerGenerationsUseCase {
  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
    private readonly runner: GenerationRunnerService,
  ) {}

  /** Сколько генераций остановлено. */
  async execute(ownerId: string): Promise<number> {
    const active = await this.jobs.findActiveByOwner(ownerId);
    const stopped = await Promise.all(active.map(({ id }) => this.runner.requestStop(id)));

    return stopped.filter(Boolean).length;
  }
}
