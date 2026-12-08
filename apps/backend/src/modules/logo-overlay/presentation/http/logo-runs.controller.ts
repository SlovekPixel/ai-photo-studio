import { StorageMutationInterceptor } from '~/core/storage/presentation/http/storage-mutation.interceptor';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUserType } from 'types/auth';
import type { ResultRunArchiveTicketType } from 'types/gallery';
import type {
  LogoPhotosResultType,
  LogoRunDetailsType,
  LogoRunsListType,
  LogoRunType,
  LogoStorageResultType,
} from 'types/logo-overlay';
import { CurrentUser } from '~/core/auth/presentation/http/decorators/current-user.decorator';
import { Public } from '~/core/auth/presentation/http/decorators/public.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import type {
  ILogoRunsControllerPort,
  UploadedLogoPhotoType,
} from '~/modules/logo-overlay/application/port/logo-runs.controller.port';
import { AddLogoPhotosUseCase } from '~/modules/logo-overlay/application/use-cases/add-logo-photos.use-case';
import { CreateLogoArchiveTicketUseCase } from '~/modules/logo-overlay/application/use-cases/create-logo-archive-ticket.use-case';
import { CreateLogoRunUseCase } from '~/modules/logo-overlay/application/use-cases/create-logo-run.use-case';
import { DeleteLogoFilesUseCase } from '~/modules/logo-overlay/application/use-cases/delete-logo-files.use-case';
import { DeleteLogoRunUseCase } from '~/modules/logo-overlay/application/use-cases/delete-logo-run.use-case';
import { FinishLogoRunUseCase } from '~/modules/logo-overlay/application/use-cases/finish-logo-run.use-case';
import { GetLogoArchiveUseCase } from '~/modules/logo-overlay/application/use-cases/get-logo-archive.use-case';
import { GetLogoFileUseCase } from '~/modules/logo-overlay/application/use-cases/get-logo-file.use-case';
import { GetLogoRunUseCase } from '~/modules/logo-overlay/application/use-cases/get-logo-run.use-case';
import { GetLogoRunsUseCase } from '~/modules/logo-overlay/application/use-cases/get-logo-runs.use-case';
import {
  LogoPhotosUpload,
  SvgRasterUpload,
} from '~/modules/logo-overlay/presentation/http/decorators/logo-photos-upload.decorator';
import {
  DeleteLogoFilesDto,
  LogoArchiveQueryDto,
  LogoArchiveTicketDto,
  LogoArchiveTicketRequestDto,
  LogoFileParamDto,
  LogoPhotosResultDto,
  LogoRunDetailsDto,
  LogoRunDto,
  LogoRunParamDto,
  LogoRunsListDto,
  LogoStorageResultDto,
  SvgPlacementQueryDto,
} from '~/modules/logo-overlay/presentation/http/dto/logo-dtos';
import {
  AddLogoPhotosSwagger,
  CreateLogoArchiveTicketSwagger,
  CreateLogoRunSwagger,
  CreateSvgRunSwagger,
  DeleteLogoFilesSwagger,
  DeleteLogoRunSwagger,
  FinishLogoRunSwagger,
  GetLogoArchiveSwagger,
  GetLogoFileSwagger,
  GetLogoRunSwagger,
  GetLogoRunsSwagger,
} from '~/modules/logo-overlay/presentation/http/swagger/logo-runs.swagger';
import { toDownloadResponse, toFileResponse } from '~/shared/http/file-response';

/**
 * «Добавление логотипа»: запуски («архивы») и фото с логотипом. Любой вошедший — свои, администратор — все;
 * чужого запуска для пользователя нет (404).
 */
@ApiTags('Logo overlay')
@UseInterceptors(StorageMutationInterceptor)
@Controller('logo-runs')
export class LogoRunsController implements ILogoRunsControllerPort {
  constructor(
    private readonly getRunsUseCase: GetLogoRunsUseCase,
    private readonly createRunUseCase: CreateLogoRunUseCase,
    private readonly getRunUseCase: GetLogoRunUseCase,
    private readonly addPhotosUseCase: AddLogoPhotosUseCase,
    private readonly getFileUseCase: GetLogoFileUseCase,
    private readonly deleteFilesUseCase: DeleteLogoFilesUseCase,
    private readonly deleteRunUseCase: DeleteLogoRunUseCase,
    private readonly createArchiveTicketUseCase: CreateLogoArchiveTicketUseCase,
    private readonly getArchiveUseCase: GetLogoArchiveUseCase,
    private readonly finishRunUseCase: FinishLogoRunUseCase,
  ) {}

  @Get()
  @GetLogoRunsSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: LogoRunsListDto })
  getRuns(@CurrentUser() user: AuthUserType): Promise<LogoRunsListType> {
    return this.getRunsUseCase.execute(user);
  }

  @Post()
  @CreateLogoRunSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: LogoRunDto })
  async createRun(
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LogoRunType> {
    const run = await this.createRunUseCase.execute(user);
    setLogComment(response, `Добавление логотипа: запуск «${run.name}»`);

    return run;
  }

  @Post('svg')
  @SvgRasterUpload()
  @CreateSvgRunSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: LogoRunDto })
  async createSvgRun(
    @Query() placement: SvgPlacementQueryDto,
    @UploadedFiles() files: UploadedLogoPhotoType[] | undefined,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LogoRunType> {
    const raster = files?.[0]?.buffer;
    if (!raster) throw new BadRequestException('Добавьте изображение логотипа из SVG');

    const run = await this.createRunUseCase.execute(user, { raster, placement });
    setLogComment(response, `Добавление SVG: запуск «${run.name}»`);

    return run;
  }

  @Get(':id')
  @GetLogoRunSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: LogoRunDetailsDto })
  getRun(
    @Param() { id }: LogoRunParamDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<LogoRunDetailsType> {
    return this.getRunUseCase.execute(id, user);
  }

  @Post(':id/photos')
  @LogoPhotosUpload()
  @AddLogoPhotosSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: LogoPhotosResultDto })
  async addPhotos(
    @Param() { id }: LogoRunParamDto,
    @UploadedFiles() files: UploadedLogoPhotoType[] | undefined,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LogoPhotosResultType> {
    const result = await this.addPhotosUseCase.execute(
      id,
      (files ?? []).map(({ originalname, buffer }) => ({
        originalName: originalname,
        data: buffer,
      })),
      user,
    );
    setLogComment(
      response,
      `Логотип в «${result.run.name}»: обработано ${result.processed.length}, не принято ${result.rejected.length}`,
    );

    return result;
  }

  @Post(':id/finish')
  @HttpCode(HttpStatus.NO_CONTENT)
  @FinishLogoRunSwagger()
  async finishRun(
    @Param() { id }: LogoRunParamDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<void> {
    await this.finishRunUseCase.execute(id, user);
  }

  @Get(':id/files/:fileId')
  @GetLogoFileSwagger()
  async getFile(
    @Param() { id, fileId }: LogoFileParamDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
    @Query('preview') preview?: string,
  ): Promise<StreamableFile> {
    return toFileResponse(
      response,
      await this.getFileUseCase.execute(id, fileId, user, preview === '1'),
    );
  }

  // удаление — действие, а не ресурс: список ID — в теле, а у DELETE тела не бывает
  @Post(':id/files/delete')
  @HttpCode(HttpStatus.OK)
  @DeleteLogoFilesSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: LogoStorageResultDto })
  async deleteFiles(
    @Param() { id }: LogoRunParamDto,
    @Body() { fileIds }: DeleteLogoFilesDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LogoStorageResultType> {
    const { deleted, result } = await this.deleteFilesUseCase.execute(id, fileIds, user);
    setLogComment(response, `Добавление логотипа: удалено фото ${deleted}`);

    return result;
  }

  @Delete(':id')
  @DeleteLogoRunSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: LogoStorageResultDto })
  async deleteRun(
    @Param() { id }: LogoRunParamDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LogoStorageResultType> {
    const { run, result } = await this.deleteRunUseCase.execute(id, user);
    setLogComment(
      response,
      `Добавление логотипа: удалён архив «${run.name}», фото ${run.filesCount}`,
    );

    return result;
  }

  @Post(':id/archive-ticket')
  @CreateLogoArchiveTicketSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: LogoArchiveTicketDto })
  createArchiveTicket(
    @Param() { id }: LogoRunParamDto,
    @Body() { fileIds }: LogoArchiveTicketRequestDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<ResultRunArchiveTicketType> {
    return this.createArchiveTicketUseCase.execute(id, fileIds ?? null, user);
  }

  // Браузер качает по обычной ссылке, без access-токена: доступ — по одноразовому пропуску из archive-ticket
  @Public()
  @Get(':id/archive')
  @GetLogoArchiveSwagger()
  async getArchive(
    @Param() { id }: LogoRunParamDto,
    @Query() { ticket }: LogoArchiveQueryDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const archive = await this.getArchiveUseCase.execute(id, ticket);

    // запись появится, только если архив ушёл целиком
    setLogComment(
      response,
      `Архив логотипов «${archive.runName}» скачал ${archive.downloadedBy}: фото ${archive.filesCount}`,
    );

    return toDownloadResponse(response, archive);
  }
}
