import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import type { IGenerationJobsStorePort } from '~/modules/generations/application/ports/generation-jobs-store.port';
import { canManageJob } from '~/modules/generations/domain/rules/generation-job.rule';
import type { GenerationJobRecordType } from '~/modules/generations/domain/types/generation-job.type';

/** Генерацию смотрят все вошедшие — история общая, как и галерея. */
export const findJob = async (
  jobs: IGenerationJobsStorePort,
  id: string,
): Promise<GenerationJobRecordType> => {
  const job = await jobs.findById(id);
  if (!job) throw new NotFoundException(GENERATIONS_MESSAGES.jobNotFound);

  return job;
};

/** Остановить и удалить генерацию могут только её автор и администратор. */
export const findManageableJob = async (
  jobs: IGenerationJobsStorePort,
  id: string,
  user: AuthUserType,
): Promise<GenerationJobRecordType> => {
  const job = await findJob(jobs, id);
  if (!canManageJob(job, user)) throw new ForbiddenException(GENERATIONS_MESSAGES.notJobManager);

  return job;
};
