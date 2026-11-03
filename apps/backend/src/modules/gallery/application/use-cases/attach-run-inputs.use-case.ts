import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { PHOTO_STORAGE_LIMIT_BYTES } from 'constants/gallery';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import {
  type IResultRunsRepositoryPort,
  RESULT_RUNS_REPOSITORY_PORT,
} from '~/modules/gallery/application/ports/result-runs-repository.port';
import type { NewRunInputType } from '~/modules/gallery/domain/types/result-run.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/**
 * Изображения формы запуска (базовое в обложках, изображения воронки) остаются с генерацией:
 * по ним история показывает, что было на входе. Они уже в хранилище — сюда приходят только их описи.
 * Место занимают в общем лимите, освобождают вместе с генерацией или набором. Нужен modules/generations.
 */
@Injectable()
export class AttachRunInputsUseCase {
  constructor(
    @Inject(RESULT_RUNS_REPOSITORY_PORT)
    private readonly resultRuns: IResultRunsRepositoryPort,
  ) {}

  async execute(runId: string, inputs: readonly NewRunInputType[]): Promise<void> {
    if (inputs.length === 0) return;

    const result = await this.resultRuns.addInputs(runId, inputs, PHOTO_STORAGE_LIMIT_BYTES);

    if (result === 'run-not-found')
      throw new ErrorWithDetails({
        status: HttpStatus.NOT_FOUND,
        message: GALLERY_MESSAGES.resultsSetGone,
        details: GALLERY_MESSAGES.resultsSetGoneDetails,
      });
    if (result === 'storage-full')
      throw new ErrorWithDetails({
        status: HttpStatus.CONFLICT,
        message: GALLERY_MESSAGES.inputsStorageFull,
        details: GALLERY_MESSAGES.resultsStorageFullDetails,
      });
  }
}
