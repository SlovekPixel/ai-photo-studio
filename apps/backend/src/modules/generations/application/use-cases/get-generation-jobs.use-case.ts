import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { GenerationJobsPageType, GenerationJobsQueryType } from 'types/generations';
import { toGenerationJobSummary } from '~/modules/generations/application/mappers/generation-job.mapper';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';

/** История генераций всех пользователей постранично, новые первыми; mine — только свои. */
@Injectable()
export class GetGenerationJobsUseCase {
  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
  ) {}

  async execute(
    { page, pageSize, workflow, excludeWorkflow, status, mine }: GenerationJobsQueryType,
    user: AuthUserType,
  ): Promise<GenerationJobsPageType> {
    const { items, total } = await this.jobs.findPage({
      page,
      pageSize,
      workflow,
      excludeWorkflow,
      status,
      ownerId: mine ? user.id : undefined,
    });

    return {
      items: items.map((job) => toGenerationJobSummary(job, user)),
      total,
      page,
      pageSize,
    };
  }
}
