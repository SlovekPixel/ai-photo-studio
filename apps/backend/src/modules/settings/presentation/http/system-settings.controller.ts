import { Body, Controller, Get, HttpCode, HttpStatus, Put, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { createZodDto, ZodResponse } from 'nestjs-zod';
import type { S3SettingsType } from 'types/settings';
import {
  changeAdminPasswordSchema,
  s3SettingsSchema,
  saveS3SettingsSchema,
} from 'types/settings/schemas';
import { AdminPasswordService } from '~/core/auth/application/services/admin-password.service';
import {
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_OPTIONS,
} from '~/core/auth/presentation/http/constants/refresh-cookie';
import { IsAdmin } from '~/core/auth/presentation/http/decorators/is-admin.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import { AuthRateLimit } from '~/core/rate-limit/presentation/http/decorators/auth-rate-limit.decorator';
import { ManagedS3StorageAdapter } from '~/core/storage/infrastructure/adapters/managed-s3-storage.adapter';

class ChangeAdminPasswordDto extends createZodDto(changeAdminPasswordSchema) {}
class S3SettingsDto extends createZodDto(s3SettingsSchema) {}
class SaveS3SettingsDto extends createZodDto(saveS3SettingsSchema) {}

@ApiTags('Settings')
@ApiBearerAuth()
@IsAdmin()
@Controller('settings')
export class SystemSettingsController {
  constructor(
    private readonly adminPassword: AdminPasswordService,
    private readonly storage: ManagedS3StorageAdapter,
  ) {}

  @Put('password')
  @AuthRateLimit()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Сменить пароль администратора' })
  async changePassword(
    @Body() { currentPassword, newPassword }: ChangeAdminPasswordDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.adminPassword.change(currentPassword, newPassword);
    response.clearCookie(REFRESH_COOKIE_NAME, REFRESH_COOKIE_OPTIONS);
    setLogComment(response, 'Пароль администратора изменён');
  }

  @Get('storage')
  @ApiOperation({ summary: 'Посмотреть настройки S3 без ключей' })
  @ZodResponse({ status: HttpStatus.OK, type: S3SettingsDto })
  getStorage(): Promise<S3SettingsType> {
    return this.storage.describe();
  }

  @Put('storage')
  @ApiOperation({ summary: 'Проверить и применить настройки S3' })
  @ZodResponse({ status: HttpStatus.OK, type: S3SettingsDto })
  async saveStorage(
    @Body() body: SaveS3SettingsDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<S3SettingsType> {
    const result = await this.storage.save(body);
    setLogComment(response, 'Настройки S3 сохранены');

    return result;
  }
}
