import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { GenerationJobType } from 'types/generations';
import { toGenerationJob } from '~/modules/generations/application/mappers/generation-job.mapper';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import { findManageableJob } from '~/modules/generations/application/services/find-job';
import { GenerationRunnerService } from '~/modules/generations/application/services/generation-runner.service';

/**
 * Остановка: генерация в очереди снимается с неё сразу, идущая — мягко, как кнопка Stop
 * в Python-версии: запущенные задачи дорабатывают и сохраняют результат, новые не начинаются.
 * Останавливают автор и администратор. Повторный вызов и вызов после окончания безопасны.
 */
@Injectable()
export class StopGenerationUseCase {
  private readonly logger = new Logger('Generations');

  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
    private readonly runner: GenerationRunnerService,
  ) {}

  async execute(id: string, user: AuthUserType): Promise<GenerationJobType> {
    const job = await findManageableJob(this.jobs, id, user);
    const stopping = await this.runner.requestStop(job.id);

    if (stopping)
      this.logger.log(`Генерация ${job.id} (${job.ownerLogin}) останавливается: ${user.login}`);

    // остановка правит и задачи (снятая с очереди — все «не запущены»): отдаём свежую запись
    return toGenerationJob((await this.jobs.findById(job.id)) ?? job, user);
  }
}
