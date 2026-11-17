import type { MessageEvent, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import type { Observable } from 'rxjs';
import type { AuthUserType } from 'types/auth';
import type { ResultFileDeletionResultType } from 'types/gallery';
import type {
  GenerationJobsPageType,
  GenerationJobsQueryType,
  GenerationJobType,
  RerunTaskType,
} from 'types/generations';
import type { GenerationInputParamType } from '~/modules/generations/domain/types/generation-input-param.type';
import type { GenerationItemParamType } from '~/modules/generations/domain/types/generation-item-param.type';
import type { GenerationJobIdParamType } from '~/modules/generations/domain/types/generation-job-id-param.type';
import type { GenerationResultParamType } from '~/modules/generations/domain/types/generation-result-param.type';

export interface IGenerationJobsControllerPort {
  getJobs(query: GenerationJobsQueryType, user: AuthUserType): Promise<GenerationJobsPageType>;
  getJob(params: GenerationJobIdParamType, user: AuthUserType): Promise<GenerationJobType>;
  getInput(params: GenerationInputParamType, response: Response): Promise<StreamableFile>;
  stop(
    params: GenerationJobIdParamType,
    user: AuthUserType,
    response: Response,
  ): Promise<GenerationJobType>;
  delete(params: GenerationJobIdParamType, user: AuthUserType, response: Response): Promise<void>;
  deleteResult(
    params: GenerationResultParamType,
    user: AuthUserType,
    response: Response,
  ): Promise<ResultFileDeletionResultType>;
  rerunTask(
    params: GenerationItemParamType,
    body: RerunTaskType,
    user: AuthUserType,
    response: Response,
  ): Promise<GenerationJobType>;
  watch(params: GenerationJobIdParamType, user: AuthUserType): Promise<Observable<MessageEvent>>;
}
