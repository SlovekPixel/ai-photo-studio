import { ForbiddenException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { GenerationEditWorkflowName } from 'constants/generations';
import type { AuthUserType } from 'types/auth';
import type { EditGenerationType, GenerationJobType } from 'types/generations';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import { findJob } from '~/modules/generations/application/services/find-job';
import { StartGenerationUseCase } from '~/modules/generations/application/use-cases/start-generation.use-case';
import { canManageJob, isJobActive } from '~/modules/generations/domain/rules/generation-job.rule';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/**
 * Точечная правка результата: правленый файл ляжет в папку той же генерации, поэтому править её
 * результаты могут те же, кто может их удалять, — её автор и администратор, и только когда она закончилась.
 * Дальше правка — обычная генерация: встаёт в очередь, видна в истории, её можно остановить.
 */
@Injectable()
export class StartResultEditUseCase {
  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
    private readonly startGeneration: StartGenerationUseCase,
  ) {}

  async execute(
    owner: AuthUserType,
    workflow: GenerationEditWorkflowName,
    request: EditGenerationType,
  ): Promise<GenerationJobType> {
    // у папки результатов и генерации один ID
    const edited = await findJob(this.jobs, request.runId);
    if (!canManageJob(edited, owner))
      throw new ForbiddenException(GENERATIONS_MESSAGES.notEditManager);
    if (isJobActive(edited.status))
      throw new ErrorWithDetails({
        status: HttpStatus.CONFLICT,
        message: GENERATIONS_MESSAGES.editRunActive,
        details: GENERATIONS_MESSAGES.editRunActiveDetails,
      });

    return this.startGeneration.execute(owner, workflow, request);
  }
}
