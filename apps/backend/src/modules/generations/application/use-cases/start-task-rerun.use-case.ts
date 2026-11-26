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
import type { GenerationJobType, RerunTasksType } from 'types/generations';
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
  /** Генерация, чьи задачи перезапустили, — для журнала. */
  source: GenerationJobRecordType;
  /** Номера перезапущенных задач в ней, с 0, по порядку. */
  itemIndexes: number[];
}

/**
 * Перезапуск выбранных задач закончившейся генерации с другим промптом — из истории. Новые результаты лягут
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
    { itemIndexes, prompt }: RerunTasksType,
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
    // по порядку задач и без повторов: в том же порядке они пойдут в очередь
    const indexes = [...new Set(itemIndexes)].toSorted((a, b) => a - b);
    if (indexes.some((index) => !source.items[index]))
      throw new NotFoundException(GENERATIONS_MESSAGES.rerunItemNotFound);

    const input: RerunInputType = {
      rerun: this.toRerunRef(source, indexes),
      prompt,
      ...('model' in source.input && source.input.model ? { model: source.input.model } : {}),
      // те же файлы формы, что ушли в исходную задачу
      ...Object.fromEntries(storedImagesOf(source.input).map(({ field, image }) => [field, image])),
    };

    return {
      job: await this.startGeneration.executeStored(owner, source.workflow, input),
      source,
      itemIndexes: indexes,
    };
  }

  /** Перезапуск перезапуска — те же задачи исходной генерации: результаты лягут в ту же папку. */
  private toRerunRef(source: GenerationJobRecordType, itemIndexes: number[]): RerunRefType {
    if (isRerunInput(source.input)) {
      const { jobId, tasks } = source.input.rerun;

      // задача перезапуска с номером k — k-я из перезапущенных задач исходной генерации
      return { jobId, tasks: itemIndexes.map((index) => tasks[index]!) };
    }

    return {
      jobId: source.id,
      tasks: itemIndexes.map((itemIndex) => ({
        itemIndex,
        taskIndex: toRerunTaskIndex(source.workflow, source.items, itemIndex),
      })),
    };
  }
}
