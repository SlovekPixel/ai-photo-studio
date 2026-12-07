import { StorageMutationInterceptor } from '~/core/storage/presentation/http/storage-mutation.interceptor';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  type MessageEvent,
  Param,
  Post,
  Query,
  Res,
  Sse,
  StreamableFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { Observable } from 'rxjs';
import type { AuthUserType } from 'types/auth';
import type { ResultFileDeletionResultType } from 'types/gallery';
import type { GenerationJobsPageType, GenerationJobType } from 'types/generations';
import { CurrentUser } from '~/core/auth/presentation/http/decorators/current-user.decorator';
import {
  type IValidatedConfigPort,
  VALIDATED_CONFIG_PORT,
} from '~/core/config/application/ports/validated-config.port';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import type { IGenerationJobsControllerPort } from '~/modules/generations/application/port/generation-jobs.controller.port';
import { DeleteGenerationResultUseCase } from '~/modules/generations/application/use-cases/delete-generation-result.use-case';
import { DeleteGenerationUseCase } from '~/modules/generations/application/use-cases/delete-generation.use-case';
import { GetGenerationInputUseCase } from '~/modules/generations/application/use-cases/get-generation-input.use-case';
import { GetGenerationJobUseCase } from '~/modules/generations/application/use-cases/get-generation-job.use-case';
import { GetGenerationJobsUseCase } from '~/modules/generations/application/use-cases/get-generation-jobs.use-case';
import { StartTaskRerunUseCase } from '~/modules/generations/application/use-cases/start-task-rerun.use-case';
import { StopGenerationUseCase } from '~/modules/generations/application/use-cases/stop-generation.use-case';
import { WatchGenerationJobUseCase } from '~/modules/generations/application/use-cases/watch-generation-job.use-case';
import { GenerationInputParamDto } from '~/modules/generations/presentation/http/dto/generation-input-param.dto';
import { GenerationJobIdParamDto } from '~/modules/generations/presentation/http/dto/generation-job-id-param.dto';
import { GenerationJobDto } from '~/modules/generations/presentation/http/dto/generation-job.dto';
import { GenerationJobsPageDto } from '~/modules/generations/presentation/http/dto/generation-jobs-page.dto';
import { GenerationJobsQueryDto } from '~/modules/generations/presentation/http/dto/generation-jobs-query.dto';
import { GenerationResultParamDto } from '~/modules/generations/presentation/http/dto/generation-result-param.dto';
import { RerunTasksDto } from '~/modules/generations/presentation/http/dto/rerun-tasks.dto';
import { ResultFileDeletionResultDto } from '~/modules/generations/presentation/http/dto/result-file-deletion-result.dto';
import { toEventStream } from '~/modules/generations/presentation/http/helpers/to-event-stream';
import { DeleteGenerationResultSwagger } from '~/modules/generations/presentation/http/swagger/delete-generation-result.swagger';
import { DeleteGenerationSwagger } from '~/modules/generations/presentation/http/swagger/delete-generation.swagger';
import { GetGenerationInputSwagger } from '~/modules/generations/presentation/http/swagger/get-generation-input.swagger';
import { GetGenerationJobSwagger } from '~/modules/generations/presentation/http/swagger/get-generation-job.swagger';
import { GetGenerationJobsSwagger } from '~/modules/generations/presentation/http/swagger/get-generation-jobs.swagger';
import { RerunTasksSwagger } from '~/modules/generations/presentation/http/swagger/rerun-tasks.swagger';
import { StopGenerationSwagger } from '~/modules/generations/presentation/http/swagger/stop-generation.swagger';
import { WatchGenerationJobSwagger } from '~/modules/generations/presentation/http/swagger/watch-generation-job.swagger';
import { toFileResponse } from '~/shared/http/file-response';

const EVENTS_HEARTBEAT_MS = 15_000;

/**
 * Генерации: история, ход, остановка и удаление — целиком или по одному результату, перезапуск задачи
 * с другим промптом. Смотрят все вошедшие — останавливают, удаляют и перезапускают автор и администратор.
 */
@ApiTags('Generations')
@UseInterceptors(StorageMutationInterceptor)
@Controller('generations/jobs')
export class GenerationJobsController implements IGenerationJobsControllerPort {
  constructor(
    @Inject(VALIDATED_CONFIG_PORT)
    private readonly config: IValidatedConfigPort,
    private readonly getJobsUseCase: GetGenerationJobsUseCase,
    private readonly getJobUseCase: GetGenerationJobUseCase,
    private readonly getInputUseCase: GetGenerationInputUseCase,
    private readonly stopGeneration: StopGenerationUseCase,
    private readonly deleteGeneration: DeleteGenerationUseCase,
    private readonly deleteGenerationResult: DeleteGenerationResultUseCase,
    private readonly startTaskRerun: StartTaskRerunUseCase,
    private readonly watchJob: WatchGenerationJobUseCase,
  ) {}

  @Get()
  @GetGenerationJobsSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: GenerationJobsPageDto })
  getJobs(
    @Query() query: GenerationJobsQueryDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<GenerationJobsPageType> {
    return this.getJobsUseCase.execute(query, user);
  }

  @Get(':id')
  @GetGenerationJobSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: GenerationJobDto })
  getJob(
    @Param() { id }: GenerationJobIdParamDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<GenerationJobType> {
    return this.getJobUseCase.execute(id, user);
  }

  @Get(':id/inputs/:field')
  @GetGenerationInputSwagger()
  async getInput(
    @Param() { id, field }: GenerationInputParamDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return toFileResponse(response, await this.getInputUseCase.execute(id, field));
  }

  @Post(':id/stop')
  @HttpCode(HttpStatus.OK)
  @StopGenerationSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: GenerationJobDto })
  async stop(
    @Param() { id }: GenerationJobIdParamDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GenerationJobType> {
    const job = await this.stopGeneration.execute(id, user);

    setLogComment(
      response,
      `Остановка генерации «${GENERATION_WORKFLOW_TITLES[job.workflow]}» (${job.ownerLogin})`,
    );

    return job;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @DeleteGenerationSwagger()
  async delete(
    @Param() { id }: GenerationJobIdParamDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const job = await this.deleteGeneration.execute(id, user);

    setLogComment(
      response,
      `Удаление генерации «${GENERATION_WORKFLOW_TITLES[job.workflow]}» (${job.ownerLogin})`,
    );
  }

  @Delete(':id/results/:fileId')
  @DeleteGenerationResultSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: ResultFileDeletionResultDto })
  async deleteResult(
    @Param() { id, fileId }: GenerationResultParamDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ResultFileDeletionResultType> {
    const { job, file, result } = await this.deleteGenerationResult.execute(id, fileId, user);

    setLogComment(
      response,
      `Удаление результата «${file.name}» генерации «${GENERATION_WORKFLOW_TITLES[job.workflow]}» (${job.ownerLogin})`,
    );

    return result;
  }

  @Post(':id/rerun')
  @RerunTasksSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: GenerationJobDto })
  async rerunTasks(
    @Param() { id }: GenerationJobIdParamDto,
    @Body() body: RerunTasksDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GenerationJobType> {
    const { job, source, itemIndexes } = await this.startTaskRerun.execute(user, id, body);

    setLogComment(
      response,
      `Перезапуск задач ${itemIndexes.map((index) => index + 1).join(', ')} генерации ` +
        `«${source.name ?? GENERATION_WORKFLOW_TITLES[source.workflow]}» (${source.ownerLogin}) ` +
        `с новым промптом: место в очереди ${job.queuePosition}`,
    );

    return job;
  }

  @Sse(':id/events')
  @WatchGenerationJobSwagger()
  async watch(
    @Param() { id }: GenerationJobIdParamDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<Observable<MessageEvent>> {
    // успешный поток не подписан и в журнал не попадает: он длится минутами и переоткрывается
    const events$ = await this.watchJob.execute(id, user);

    return toEventStream(events$, {
      heartbeatMs: EVENTS_HEARTBEAT_MS,
      lifetimeMs: this.config.get('JWT_ACCESS_EXPIRES_IN'),
    });
  }
}
