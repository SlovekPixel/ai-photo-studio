import { StorageMutationInterceptor } from '~/core/storage/presentation/http/storage-mutation.interceptor';
import {
  Controller,
  HttpStatus,
  Param,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUserType } from 'types/auth';
import type { PhotoSetType, PhotosUploadResultType } from 'types/gallery';
import { CurrentUser } from '~/core/auth/presentation/http/decorators/current-user.decorator';
import { toPhotoSet } from '~/modules/gallery/application/mappers/photo-sets.mapper';
import type { UploadedPhotoFileType } from '~/modules/gallery/application/port/photo-sets.controller.port';
import { CreateUpscaleUploadUseCase } from '~/modules/gallery/application/use-cases/create-upscale-upload.use-case';
import { UploadPhotosUseCase } from '~/modules/gallery/application/use-cases/upload-photos.use-case';
import { PhotosUpload } from '~/modules/gallery/presentation/http/decorators/photos-upload.decorator';
import { PhotoSetIdParamDto } from '~/modules/gallery/presentation/http/dto/photo-set-id-param.dto';
import { PhotoSetDto } from '~/modules/gallery/presentation/http/dto/photo-set.dto';
import { PhotosUploadResultDto } from '~/modules/gallery/presentation/http/dto/photos-upload-result.dto';
import { toIncomingPhotos } from '~/modules/gallery/presentation/http/helpers/incoming-photos';

@ApiTags('Generations')
@UseInterceptors(StorageMutationInterceptor)
@Controller('generations/seedvr2-upscale/uploads')
export class UpscaleUploadsController {
  constructor(
    private readonly createUpload: CreateUpscaleUploadUseCase,
    private readonly uploadPhotos: UploadPhotosUseCase,
  ) {}

  @Post()
  @ZodResponse({ status: HttpStatus.CREATED, type: PhotoSetDto })
  async create(@CurrentUser() user: AuthUserType): Promise<PhotoSetType> {
    return toPhotoSet(await this.createUpload.execute(user), user);
  }

  @Post(':id/photos')
  @ApiConsumes('multipart/form-data')
  @PhotosUpload()
  @ZodResponse({ status: HttpStatus.CREATED, type: PhotosUploadResultDto })
  addPhotos(
    @Param() { id }: PhotoSetIdParamDto,
    @UploadedFiles() files: UploadedPhotoFileType[] | undefined,
    @CurrentUser() user: AuthUserType,
  ): Promise<PhotosUploadResultType> {
    return this.uploadPhotos.uploadForUpscale(id, toIncomingPhotos(files), user);
  }
}
