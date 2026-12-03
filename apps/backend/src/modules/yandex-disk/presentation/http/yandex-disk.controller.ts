import { Body, Controller, Get, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUserType } from 'types/auth';
import type {
  DiskUploadPreviewType,
  DiskUploadsListType,
  DiskUploadType,
  YandexDiskStatusType,
} from 'types/yandex-disk';
import { CurrentUser } from '~/core/auth/presentation/http/decorators/current-user.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import type { IYandexDiskControllerPort } from '~/modules/yandex-disk/application/port/yandex-disk.controller.port';
import { GetDiskUploadsUseCase } from '~/modules/yandex-disk/application/use-cases/get-disk-uploads.use-case';
import { GetYandexDiskStatusUseCase } from '~/modules/yandex-disk/application/use-cases/get-yandex-disk-status.use-case';
import { StartDiskUploadUseCase } from '~/modules/yandex-disk/application/use-cases/start-disk-upload.use-case';
import { DiskUploadFilesService } from '~/modules/yandex-disk/application/services/disk-upload-files.service';
import { DiskUploadPreviewDto } from '~/modules/yandex-disk/presentation/http/dto/disk-upload-preview.dto';
import { DiskUploadDto } from '~/modules/yandex-disk/presentation/http/dto/disk-upload.dto';
import { DiskUploadsListDto } from '~/modules/yandex-disk/presentation/http/dto/disk-uploads-list.dto';
import { StartDiskUploadDto } from '~/modules/yandex-disk/presentation/http/dto/start-disk-upload.dto';
import { YandexDiskStatusDto } from '~/modules/yandex-disk/presentation/http/dto/yandex-disk-status.dto';
import { GetDiskUploadsSwagger } from '~/modules/yandex-disk/presentation/http/swagger/get-disk-uploads.swagger';
import { GetYandexDiskStatusSwagger } from '~/modules/yandex-disk/presentation/http/swagger/get-yandex-disk-status.swagger';
import { StartDiskUploadSwagger } from '~/modules/yandex-disk/presentation/http/swagger/start-disk-upload.swagger';

/** Выгрузка результатов генераций на Яндекс Диск компании. Доступно всем вошедшим. */
@ApiTags('Yandex Disk')
@Controller('yandex-disk')
export class YandexDiskController implements IYandexDiskControllerPort {
  constructor(
    private readonly uploadFiles: DiskUploadFilesService,
    private readonly getStatusUseCase: GetYandexDiskStatusUseCase,
    private readonly startUploadUseCase: StartDiskUploadUseCase,
    private readonly getUploadsUseCase: GetDiskUploadsUseCase,
  ) {}

  @Get('status')
  @GetYandexDiskStatusSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: YandexDiskStatusDto })
  getStatus(): Promise<YandexDiskStatusType> {
    return this.getStatusUseCase.execute();
  }

  @Post('uploads/preview')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Посмотреть папки назначения выбранных результатов' })
  @ZodResponse({ status: HttpStatus.OK, type: DiskUploadPreviewDto })
  preview(@Body() body: StartDiskUploadDto): Promise<DiskUploadPreviewType> {
    return this.uploadFiles.preview(body);
  }

  @Post('uploads')
  @StartDiskUploadSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: DiskUploadDto })
  async startUpload(
    @Body() body: StartDiskUploadDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<DiskUploadType> {
    const upload = await this.startUploadUseCase.execute(user, body);

    setLogComment(response, `Выгрузка на Яндекс Диск в «${upload.path}»: фото ${upload.total}`);

    return upload;
  }

  @Get('uploads')
  @GetDiskUploadsSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: DiskUploadsListDto })
  getUploads(@CurrentUser() user: AuthUserType): Promise<DiskUploadsListType> {
    return this.getUploadsUseCase.execute(user);
  }
}
