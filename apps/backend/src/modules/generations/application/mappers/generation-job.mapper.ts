import { HttpException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type {
  GenerationErrorType,
  GenerationItemType,
  GenerationJobSummaryType,
  GenerationJobType,
} from 'types/generations';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import { ComfyError } from '~/modules/generations/domain/errors/comfy.error';
import { canManageJob } from '~/modules/generations/domain/rules/generation-job.rule';
import { storedImagesOf } from '~/modules/generations/domain/rules/stored-input.rule';
import type {
  GenerationItemRecordType,
  GenerationJobRecordType,
  GenerationJobSummaryRecordType,
} from '~/modules/generations/domain/types/generation-job.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

export const toGenerationItem = ({
  label,
  status,
  error,
  prompt,
  sources,
  resultName,
  resultFileId,
  resultDeleted,
}: GenerationItemRecordType): GenerationItemType => ({
  label,
  status,
  error,
  prompt,
  sources,
  result:
    resultName === null ? null : { name: resultName, fileId: resultFileId, deleted: resultDeleted },
});

/** Сводка для того, кто смотрит: остановить и удалить генерацию могут автор и администратор. */
export const toGenerationJobSummary = (
  job: Readonly<GenerationJobSummaryRecordType>,
  viewer: AuthUserType,
): GenerationJobSummaryType => ({
  id: job.id,
  name: job.name,
  workflow: job.workflow,
  status: job.status,
  queuePosition: job.queuePosition,
  ownerLogin: job.ownerLogin,
  results: {
    setId: job.resultsSet.id,
    setName: job.resultsSet.name,
    runId: job.resultsRunId,
    folder: job.resultsFolder,
  },
  createdAt: job.createdAt.toISOString(),
  startedAt: job.startedAt?.toISOString() ?? null,
  finishedAt: job.finishedAt?.toISOString() ?? null,
  error: job.error,
  counts: job.counts,
  ...(job.model ? { model: job.model } : {}),
  prompt: job.prompt,
  width: job.width,
  rerunOf: job.rerunOf,
  canManage: canManageJob(job, viewer),
});

export const toGenerationJob = (
  job: Readonly<GenerationJobRecordType>,
  viewer: AuthUserType,
): GenerationJobType => ({
  ...toGenerationJobSummary(job, viewer),
  inputs: storedImagesOf(job.input).map(({ field, image }) => ({
    field,
    name: image.originalName,
    size: image.size,
  })),
  items: job.items.map(toGenerationItem),
});

/** Любая ошибка задачи → текст для пользователя. Сырые ошибки дают лишь подробности. */
export const toGenerationError = (error: unknown): GenerationErrorType => {
  if (error instanceof ComfyError || error instanceof ErrorWithDetails)
    return { message: error.message, ...(error.details && { details: error.details }) };
  // проверка входа при взятии из очереди: набор удалили или опустошили, пока генерация ждала
  if (error instanceof HttpException) return { message: error.message };

  if (error instanceof Error && error.name === 'AbortError')
    return { message: GENERATIONS_MESSAGES.serverStopping };

  return {
    message: GENERATIONS_MESSAGES.unexpectedError,
    details: error instanceof Error ? error.message : String(error),
  };
};
