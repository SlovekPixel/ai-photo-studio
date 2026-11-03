import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { GenerationJobType } from 'types/generations';
import { toGenerationJob } from '~/modules/generations/application/mappers/generation-job.mapper';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import { findJob } from '~/modules/generations/application/services/find-job';

/** Генерация со всеми задачами: что было на входе каждой и что получилось. Видят все вошедшие. */
@Injectable()
export class GetGenerationJobUseCase {
  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
  ) {}

  async execute(id: string, user: AuthUserType): Promise<GenerationJobType> {
    return toGenerationJob(await findJob(this.jobs, id), user);
  }
}
