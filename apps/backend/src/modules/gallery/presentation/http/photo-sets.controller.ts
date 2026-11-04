import {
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
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUserType } from 'types/auth';
import type {
  PhotoDeletionResultType,
  PhotoSetDetailsType,
  PhotoSetsListType,
  PhotoSetType,
  PhotosUploadResultType,
  ResultFileDeletionResultType,
  ResultRunArchiveTicketType,
  ResultRunDetailsType,
  StorageUsageType,
} from 'types/gallery';
import { CurrentUser } from '~/core/auth/presentation/http/decorators/current-user.decorator';
import { Public } from '~/core/auth/presentation/http/decorators/public.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import type {
  IPhotoSetsControllerPort,
  UploadedPhotoFileType,
} from '~/modules/gallery/application/port/photo-sets.controller.port';
import { CopyPhotosUseCase } from '~/modules/gallery/application/use-cases/copy-photos.use-case';
import { CreatePhotoSetUseCase } from '~/modules/gallery/application/use-cases/create-photo-set.use-case';
import { CreateResultRunArchiveTicketUseCase } from '~/modules/gallery/application/use-cases/create-result-run-archive-ticket.use-case';
import { DeletePhotoSetUseCase } from '~/modules/gallery/application/use-cases/delete-photo-set.use-case';
import { DeletePhotoUseCase } from '~/modules/gallery/application/use-cases/delete-photo.use-case';
import { DeleteResultFileUseCase } from '~/modules/gallery/application/use-cases/delete-result-file.use-case';
import { GetPhotoFileUseCase } from '~/modules/gallery/application/use-cases/get-photo-file.use-case';
import { GetPhotoSetUseCase } from '~/modules/gallery/application/use-cases/get-photo-set.use-case';
import { GetPhotoSetsUseCase } from '~/modules/gallery/application/use-cases/get-photo-sets.use-case';
import { GetResultFileUseCase } from '~/modules/gallery/application/use-cases/get-result-file.use-case';
import { GetResultRunArchiveUseCase } from '~/modules/gallery/application/use-cases/get-result-run-archive.use-case';
import { GetResultRunUseCase } from '~/modules/gallery/application/use-cases/get-result-run.use-case';
import { GetStorageUsageUseCase } from '~/modules/gallery/application/use-cases/get-storage-usage.use-case';
import { UploadPhotosUseCase } from '~/modules/gallery/application/use-cases/upload-photos.use-case';
import { PhotosUpload } from '~/modules/gallery/presentation/http/decorators/photos-upload.decorator';
import { CopyPhotosDto } from '~/modules/gallery/presentation/http/dto/copy-photos.dto';
import { CreatePhotoSetDto } from '~/modules/gallery/presentation/http/dto/create-photo-set.dto';
import { PhotoDeletionResultDto } from '~/modules/gallery/presentation/http/dto/photo-deletion-result.dto';
import { PhotoParamDto } from '~/modules/gallery/presentation/http/dto/photo-param.dto';
import { PhotoSetDetailsDto } from '~/modules/gallery/presentation/http/dto/photo-set-details.dto';
import { PhotoSetIdParamDto } from '~/modules/gallery/presentation/http/dto/photo-set-id-param.dto';
import { PhotoSetDto } from '~/modules/gallery/presentation/http/dto/photo-set.dto';
import { PhotoSetsListDto } from '~/modules/gallery/presentation/http/dto/photo-sets-list.dto';
import { PhotosUploadResultDto } from '~/modules/gallery/presentation/http/dto/photos-upload-result.dto';
import { ResultFileDeletionResultDto } from '~/modules/gallery/presentation/http/dto/result-file-deletion-result.dto';
import { ResultFileParamDto } from '~/modules/gallery/presentation/http/dto/result-file-param.dto';
import { ResultRunArchiveQueryDto } from '~/modules/gallery/presentation/http/dto/result-run-archive-query.dto';
import { ResultRunArchiveTicketDto } from '~/modules/gallery/presentation/http/dto/result-run-archive-ticket.dto';
import { ResultRunDetailsDto } from '~/modules/gallery/presentation/http/dto/result-run-details.dto';
import { ResultRunParamDto } from '~/modules/gallery/presentation/http/dto/result-run-param.dto';
import { StorageUsageDto } from '~/modules/gallery/presentation/http/dto/storage-usage.dto';
import { toIncomingPhotos } from '~/modules/gallery/presentation/http/helpers/incoming-photos';
import { CopyPhotosSwagger } from '~/modules/gallery/presentation/http/swagger/copy-photos.swagger';
import { CreatePhotoSetSwagger } from '~/modules/gallery/presentation/http/swagger/create-photo-set.swagger';
import { CreateResultRunArchiveTicketSwagger } from '~/modules/gallery/presentation/http/swagger/create-result-run-archive-ticket.swagger';
import { DeletePhotoSetSwagger } from '~/modules/gallery/presentation/http/swagger/delete-photo-set.swagger';
import { DeletePhotoSwagger } from '~/modules/gallery/presentation/http/swagger/delete-photo.swagger';
import { DeleteResultFileSwagger } from '~/modules/gallery/presentation/http/swagger/delete-result-file.swagger';
import { GetPhotoFileSwagger } from '~/modules/gallery/presentation/http/swagger/get-photo-file.swagger';
import { GetPhotoSetSwagger } from '~/modules/gallery/presentation/http/swagger/get-photo-set.swagger';
import { GetPhotoSetsSwagger } from '~/modules/gallery/presentation/http/swagger/get-photo-sets.swagger';
import { GetResultFileSwagger } from '~/modules/gallery/presentation/http/swagger/get-result-file.swagger';
import { GetResultRunArchiveSwagger } from '~/modules/gallery/presentation/http/swagger/get-result-run-archive.swagger';
import { GetResultRunSwagger } from '~/modules/gallery/presentation/http/swagger/get-result-run.swagger';
import { GetStorageUsageSwagger } from '~/modules/gallery/presentation/http/swagger/get-storage-usage.swagger';
import { UploadPhotosSwagger } from '~/modules/gallery/presentation/http/swagger/upload-photos.swagger';
import { toDownloadResponse, toFileResponse } from '~/shared/http/file-response';

/**
 * Наборы фото галереи и результаты генераций в них. Смотрят все вошедшие;
 * догружают и удаляют — автор набора и администратор, результаты генерации — её автор и администратор.
 */
@ApiTags('Gallery')
@Controller('photo-sets')
export class PhotoSetsController implements IPhotoSetsControllerPort {
  constructor(
    private readonly getPhotoSetsUseCase: GetPhotoSetsUseCase,
    private readonly getStorageUsageUseCase: GetStorageUsageUseCase,
    private readonly createPhotoSetUseCase: CreatePhotoSetUseCase,
    private readonly getPhotoSetUseCase: GetPhotoSetUseCase,
    private readonly uploadPhotosUseCase: UploadPhotosUseCase,
    private readonly getPhotoFileUseCase: GetPhotoFileUseCase,
    private readonly deletePhotoSetUseCase: DeletePhotoSetUseCase,
    private readonly deletePhotoUseCase: DeletePhotoUseCase,
    private readonly copyPhotosUseCase: CopyPhotosUseCase,
    private readonly getResultRunUseCase: GetResultRunUseCase,
    private readonly getResultFileUseCase: GetResultFileUseCase,
    private readonly deleteResultFileUseCase: DeleteResultFileUseCase,
    private readonly createResultRunArchiveTicketUseCase: CreateResultRunArchiveTicketUseCase,
    private readonly getResultRunArchiveUseCase: GetResultRunArchiveUseCase,
  ) {}

  @Get()
  @GetPhotoSetsSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: PhotoSetsListDto })
  getPhotoSets(@CurrentUser() user: AuthUserType): Promise<PhotoSetsListType> {
    return this.getPhotoSetsUseCase.execute(user);
  }

  // до ':id': иначе «usage» разбирался бы как ID набора
  @Get('usage')
  @GetStorageUsageSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: StorageUsageDto })
  getStorageUsage(): Promise<StorageUsageType> {
    return this.getStorageUsageUseCase.execute();
  }

  @Post()
  @CreatePhotoSetSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: PhotoSetDto })
  async create(
    @Body() body: CreatePhotoSetDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PhotoSetType> {
    const set = await this.createPhotoSetUseCase.execute(body, user);

    setLogComment(response, `Набор фото «${set.name}» создан`);

    return set;
  }

  @Get(':id')
  @GetPhotoSetSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: PhotoSetDetailsDto })
  getPhotoSet(
    @Param() { id }: PhotoSetIdParamDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<PhotoSetDetailsType> {
    return this.getPhotoSetUseCase.execute(id, user);
  }

  // Части одной папки в журнал не пишутся — их сотни; создание и удаление набора пишутся
  @Post(':id/photos')
  @PhotosUpload()
  @UploadPhotosSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: PhotosUploadResultDto })
  uploadPhotos(
    @Param() { id }: PhotoSetIdParamDto,
    @UploadedFiles() files: UploadedPhotoFileType[] | undefined,
    @CurrentUser() user: AuthUserType,
  ): Promise<PhotosUploadResultType> {
    return this.uploadPhotosUseCase.execute(id, toIncomingPhotos(files), user);
  }

  @Get(':id/photos/:photoId')
  @GetPhotoFileSwagger()
  async getPhotoFile(
    @Param() { id, photoId }: PhotoParamDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return toFileResponse(response, await this.getPhotoFileUseCase.execute(id, photoId));
  }

  @Delete(':id/photos/:photoId')
  @DeletePhotoSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: PhotoDeletionResultDto })
  async deletePhoto(
    @Param() { id, photoId }: PhotoParamDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<PhotoDeletionResultType> {
    const { photo, result } = await this.deletePhotoUseCase.execute(id, photoId, user);

    setLogComment(response, `Фото «${photo.name}» удалено из набора «${result.set.name}»`);

    return result;
  }

  // Части одного копирования в журнал не пишутся, как и части загрузки: создание набора пишется
  @Post(':id/photos/copy')
  @CopyPhotosSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: PhotosUploadResultDto })
  copyPhotos(
    @Param() { id }: PhotoSetIdParamDto,
    @Body() body: CopyPhotosDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<PhotosUploadResultType> {
    return this.copyPhotosUseCase.execute(id, body, user);
  }

  @Get(':id/runs/:runId')
  @GetResultRunSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: ResultRunDetailsDto })
  getResultRun(
    @Param() { id, runId }: ResultRunParamDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<ResultRunDetailsType> {
    return this.getResultRunUseCase.execute(id, runId, user);
  }

  @Get(':id/runs/:runId/files/:fileId')
  @GetResultFileSwagger()
  async getResultFile(
    @Param() { id, runId, fileId }: ResultFileParamDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return toFileResponse(response, await this.getResultFileUseCase.execute(id, runId, fileId));
  }

  @Delete(':id/runs/:runId/files/:fileId')
  @DeleteResultFileSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: ResultFileDeletionResultDto })
  async deleteResultFile(
    @Param() { id, runId, fileId }: ResultFileParamDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ResultFileDeletionResultType> {
    const { file, run, setName, result } = await this.deleteResultFileUseCase.execute(
      id,
      runId,
      fileId,
      user,
    );

    setLogComment(
      response,
      `Результат «${file.name}» удалён из генерации «${run.folder}» набора «${setName}»`,
    );

    return result;
  }

  @Post(':id/runs/:runId/archive-ticket')
  @CreateResultRunArchiveTicketSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: ResultRunArchiveTicketDto })
  createResultRunArchiveTicket(
    @Param() { id, runId }: ResultRunParamDto,
    @CurrentUser() user: AuthUserType,
  ): Promise<ResultRunArchiveTicketType> {
    return this.createResultRunArchiveTicketUseCase.execute(id, runId, user);
  }

  // Браузер качает по обычной ссылке, без access-токена: доступ — по одноразовому пропуску из archive-ticket
  @Public()
  @Get(':id/runs/:runId/archive')
  @GetResultRunArchiveSwagger()
  async getResultRunArchive(
    @Param() { id, runId }: ResultRunParamDto,
    @Query() { ticket }: ResultRunArchiveQueryDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const archive = await this.getResultRunArchiveUseCase.execute(id, runId, ticket);

    // запись появится, только если архив ушёл целиком
    setLogComment(
      response,
      `Архив генерации «${archive.folder}» набора «${archive.setName}» скачал ${archive.downloadedBy}: результатов ${archive.filesCount}`,
    );

    return toDownloadResponse(response, archive);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @DeletePhotoSetSwagger()
  async delete(
    @Param() { id }: PhotoSetIdParamDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const set = await this.deletePhotoSetUseCase.execute(id, user);

    setLogComment(response, `Набор фото «${set.name}» удалён: фото ${set.photosCount}`);
  }
}
