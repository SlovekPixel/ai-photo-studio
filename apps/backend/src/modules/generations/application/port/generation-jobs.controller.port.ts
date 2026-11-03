import type { MessageEvent, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import type { Observable } from 'rxjs';
import type { AuthUserType } from 'types/auth';
import type {
  GenerationJobsPageType,
  GenerationJobsQueryType,
  GenerationJobType,
} from 'types/generations';
import type { GenerationInputParamType } from '~/modules/generations/domain/types/generation-input-param.type';
import type { GenerationJobIdParamType } from '~/modules/generations/domain/types/generation-job-id-param.type';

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
  watch(params: GenerationJobIdParamType, user: AuthUserType): Promise<Observable<MessageEvent>>;
}
