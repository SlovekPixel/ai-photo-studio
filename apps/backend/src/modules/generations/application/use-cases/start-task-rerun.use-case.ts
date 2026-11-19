import {
  BadRequestException,
  ForbiddenException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GENERATION_PROMPT_WORKFLOWS } from 'constants/generations';
import type { AuthUserType } from 'types/auth';
import type { GenerationJobType, RerunTaskType } from 'types/generations';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import { findJob } from '~/modules/generations/application/services/find-job';
import { StartGenerationUseCase } from '~/modules/generations/application/use-cases/start-generation.use-case';
import { canManageJob, isJobActive } from '~/modules/generations/domain/rules/generation-job.rule';
import { isRerunInput, storedImagesOf } from '~/modules/generations/domain/rules/stored-input.rule';
import { toRerunTaskIndex } from '~/modules/generations/domain/rules/task-rerun.rule';
import type {
  RerunInputType,
  RerunRefType,
} from '~/modules/generations/domain/types/generation-input.type';
import type { GenerationJobRecordType } from '~/modules/generations/domain/types/generation-job.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

export interface StartedTaskRerunType {
  job: GenerationJobType;
  /** Генерация, чью задачу перезапустили, — для журнала. */
  source: GenerationJobRecordType;
}

/**
 * Перезапуск одной задачи закончившейся генерации с другим промптом — из истории. Новый результат ляжет
 * в её папку, поэтому перезапускают те же, кто может удалять её результаты: автор и администратор.
 * Дальше это обычная генерация: встаёт в очередь, видна в истории, её можно остановить.
 */
@Injectable()
export class StartTaskRerunUseCase {
  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
    private readonly startGeneration: StartGenerationUseCase,
  ) {}

  async execute(
    owner: AuthUserType,
    jobId: string,
    itemIndex: number,
    { prompt }: RerunTaskType,
  ): Promise<StartedTaskRerunType> {
    const source = await findJob(this.jobs, jobId);
    if (!canManageJob(source, owner))
      throw new ForbiddenException(GENERATIONS_MESSAGES.notRerunManager);
    if (isJobActive(source.status))
      throw new ErrorWithDetails({
        status: HttpStatus.CONFLICT,
        message: GENERATIONS_MESSAGES.rerunJobActive,
        details: GENERATIONS_MESSAGES.rerunJobActiveDetails,
      });
    if (!GENERATION_PROMPT_WORKFLOWS.includes(source.workflow))
      throw new BadRequestException(GENERATIONS_MESSAGES.rerunNoPrompt);
    if (!source.items[itemIndex])
      throw new NotFoundException(GENERATIONS_MESSAGES.rerunItemNotFound);

    const input: RerunInputType = {
      rerun: this.toRerunRef(source, itemIndex),
      // перезапуск узнают по названию исходной генерации
      name: source.name,
      prompt,
      // те же файлы формы, что ушли в исходную задачу
      ...Object.fromEntries(storedImagesOf(source.input).map(({ field, image }) => [field, image])),
    };

    return {
      job: await this.startGeneration.executeStored(owner, source.workflow, input),
      source,
    };
  }

  /** Перезапуск перезапуска — та же задача исходной генерации: результат ляжет в ту же папку. */
  private toRerunRef(source: GenerationJobRecordType, itemIndex: number): RerunRefType {
    if (isRerunInput(source.input)) return source.input.rerun;

    return {
      jobId: source.id,
      itemIndex,
      taskIndex: toRerunTaskIndex(source.workflow, source.items, itemIndex),
    };
  }
}
