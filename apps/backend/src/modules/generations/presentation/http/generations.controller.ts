import { StorageMutationInterceptor } from '~/core/storage/presentation/http/storage-mutation.interceptor';
import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUserType } from 'types/auth';
import type { GenerationJobType, GenerationsStatusType } from 'types/generations';
import { coversGenerationSchema, funnelGenerationSchema } from 'types/generations/schemas';
import { CurrentUser } from '~/core/auth/presentation/http/decorators/current-user.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import type {
  IGenerationsControllerPort,
  UploadedFormFilesType,
} from '~/modules/generations/application/port/generations.controller.port';
import { GetGenerationsStatusUseCase } from '~/modules/generations/application/use-cases/get-generations-status.use-case';
import { StartGenerationUseCase } from '~/modules/generations/application/use-cases/start-generation.use-case';
import { ImagesUpload } from '~/modules/generations/presentation/http/decorators/images-upload.decorator';
import { CoversGenerationDto } from '~/modules/generations/presentation/http/dto/covers-generation.dto';
import { FunnelAdaptiveGenerationDto } from '~/modules/generations/presentation/http/dto/funnel-adaptive-generation.dto';
import { FunnelGenerationDto } from '~/modules/generations/presentation/http/dto/funnel-generation.dto';
import { GenerationJobDto } from '~/modules/generations/presentation/http/dto/generation-job.dto';
import { GenerationsStatusDto } from '~/modules/generations/presentation/http/dto/generations-status.dto';
import { UpscaleGenerationDto } from '~/modules/generations/presentation/http/dto/upscale-generation.dto';
import { toUploadedImage } from '~/modules/generations/presentation/http/helpers/uploaded-files';
import { GetGenerationsStatusSwagger } from '~/modules/generations/presentation/http/swagger/get-generations-status.swagger';
import { StartGenerationSwagger } from '~/modules/generations/presentation/http/swagger/start-generation.swagger';

const COVERS_FORM = { schema: coversGenerationSchema, files: { baseImage: true } };
const FUNNEL_FORM = { schema: funnelGenerationSchema, files: { image1: true, image2: false } };

/** Запись в журнале о запуске: сценарий, сколько в нём задач и какое место в очереди. */
const logStart = (response: Response, job: GenerationJobType): GenerationJobType => {
  setLogComment(
    response,
    `Генерация «${GENERATION_WORKFLOW_TITLES[job.workflow]}» в очереди: ` +
      `задач ${job.counts.total}, место ${job.queuePosition}`,
  );

  return job;
};

/**
 * Запуск генераций — по эндпоинту на сценарий (вкладку Python-версии). Доступно всем вошедшим.
 * Генерация встаёт в очередь: выполняются по одной, у пользователя — одна за раз.
 */
@ApiTags('Generations')
@UseInterceptors(StorageMutationInterceptor)
@Controller('generations')
export class GenerationsController implements IGenerationsControllerPort {
  constructor(
    private readonly getStatusUseCase: GetGenerationsStatusUseCase,
    private readonly startGeneration: StartGenerationUseCase,
  ) {}

  @Get('status')
  @GetGenerationsStatusSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: GenerationsStatusDto })
  getStatus(): Promise<GenerationsStatusType> {
    return this.getStatusUseCase.execute();
  }

  @Post('nbp-covers')
  @ImagesUpload('baseImage')
  @StartGenerationSwagger('nbp-covers', {
    description: 'Базовое изображение с каждым фото набора. Результаты — <имя фото>_00001_.png.',
    multipart: COVERS_FORM,
  })
  @ZodResponse({ status: HttpStatus.CREATED, type: GenerationJobDto })
  async startNbpCovers(
    @Body() body: CoversGenerationDto,
    @UploadedFiles() files: UploadedFormFilesType,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GenerationJobType> {
    const job = await this.startGeneration.execute(user, 'nbp-covers', {
      ...body,
      baseImage: toUploadedImage(files?.baseImage),
    });

    return logStart(response, job);
  }

  @Post('nbp-funnel-adaptive')
  @StartGenerationSwagger('nbp-funnel-adaptive', {
    description:
      'Каждое фото набора 1 со всеми фото набора 2. ' +
      'Результаты — в results/ набора 2, в подпапках по именам фото набора 1.',
  })
  @ZodResponse({ status: HttpStatus.CREATED, type: GenerationJobDto })
  async startNbpFunnelAdaptive(
    @Body() body: FunnelAdaptiveGenerationDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GenerationJobType> {
    return logStart(
      response,
      await this.startGeneration.execute(user, 'nbp-funnel-adaptive', body),
    );
  }

  @Post('nbp-funnel')
  @ImagesUpload('image1', 'image2')
  @StartGenerationSwagger('nbp-funnel', {
    description:
      'Одно-два изображения и несколько промптов (через пустую строку). ' +
      'Результаты автоматически сохраняются в креативной воронке: funnel_00001_.png…',
    multipart: FUNNEL_FORM,
  })
  @ZodResponse({ status: HttpStatus.CREATED, type: GenerationJobDto })
  async startNbpFunnel(
    @Body() body: FunnelGenerationDto,
    @UploadedFiles() files: UploadedFormFilesType,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GenerationJobType> {
    const job = await this.startGeneration.execute(user, 'nbp-funnel', {
      ...body,
      firstImage: toUploadedImage(files?.image1),
      secondImage: toUploadedImage(files?.image2),
    });

    return logStart(response, job);
  }

  @Post('gpt-covers')
  @ImagesUpload('baseImage')
  @StartGenerationSwagger('gpt-covers', {
    description: 'Базовое изображение с каждым фото набора. Результаты — под именами исходников.',
    multipart: COVERS_FORM,
  })
  @ZodResponse({ status: HttpStatus.CREATED, type: GenerationJobDto })
  async startGptCovers(
    @Body() body: CoversGenerationDto,
    @UploadedFiles() files: UploadedFormFilesType,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GenerationJobType> {
    const job = await this.startGeneration.execute(user, 'gpt-covers', {
      ...body,
      baseImage: toUploadedImage(files?.baseImage),
    });

    return logStart(response, job);
  }

  @Post('gpt-funnel-adaptive')
  @StartGenerationSwagger('gpt-funnel-adaptive', {
    description:
      'Каждое фото набора 1 с каждым фото набора 2. ' +
      'Результаты — в results/ набора 1, в подпапках по именам его фото.',
  })
  @ZodResponse({ status: HttpStatus.CREATED, type: GenerationJobDto })
  async startGptFunnelAdaptive(
    @Body() body: FunnelAdaptiveGenerationDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GenerationJobType> {
    return logStart(
      response,
      await this.startGeneration.execute(user, 'gpt-funnel-adaptive', body),
    );
  }

  @Post('seedream-covers')
  @ImagesUpload('baseImage')
  @StartGenerationSwagger('seedream-covers', {
    description:
      'Базовое изображение с каждым фото набора. По умолчанию Seedream 5.5, 2K 1776×2368 (3:4). ' +
      'Результаты — под именами исходников.',
    multipart: COVERS_FORM,
  })
  @ZodResponse({ status: HttpStatus.CREATED, type: GenerationJobDto })
  async startSeedreamCovers(
    @Body() body: CoversGenerationDto,
    @UploadedFiles() files: UploadedFormFilesType,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GenerationJobType> {
    const job = await this.startGeneration.execute(user, 'seedream-covers', {
      ...body,
      baseImage: toUploadedImage(files?.baseImage),
    });

    return logStart(response, job);
  }

  @Post('seedream-funnel-adaptive')
  @StartGenerationSwagger('seedream-funnel-adaptive', {
    description:
      'Каждое фото набора 1 с каждым фото набора 2. По умолчанию Seedream 5.5, 2K 1776×2368 (3:4). ' +
      'Результаты — в results/ набора 1, в подпапках по именам его фото.',
  })
  @ZodResponse({ status: HttpStatus.CREATED, type: GenerationJobDto })
  async startSeedreamFunnelAdaptive(
    @Body() body: FunnelAdaptiveGenerationDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GenerationJobType> {
    return logStart(
      response,
      await this.startGeneration.execute(user, 'seedream-funnel-adaptive', body),
    );
  }

  @Post('seedvr2-upscale')
  @StartGenerationSwagger('seedvr2-upscale', {
    description:
      'Апскейл каждого фото набора до минимальной ширины. Результаты — под именами исходников.',
  })
  @ZodResponse({ status: HttpStatus.CREATED, type: GenerationJobDto })
  async startUpscale(
    @Body() body: UpscaleGenerationDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GenerationJobType> {
    return logStart(response, await this.startGeneration.execute(user, 'seedvr2-upscale', body));
  }
}
