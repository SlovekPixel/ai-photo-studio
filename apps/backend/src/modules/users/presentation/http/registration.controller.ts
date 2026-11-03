import { Body, Controller, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { InvitePreviewType, RegistrationResultType } from 'types/users';
import { Public } from '~/core/auth/presentation/http/decorators/public.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import { AuthRateLimit } from '~/core/rate-limit/presentation/http/decorators/auth-rate-limit.decorator';
import type { IRegistrationControllerPort } from '~/modules/users/application/port/registration.controller.port';
import { CheckInviteUseCase } from '~/modules/users/application/use-cases/check-invite.use-case';
import { RegisterByInviteUseCase } from '~/modules/users/application/use-cases/register-by-invite.use-case';
import { InvitePreviewDto } from '~/modules/users/presentation/http/dto/invite-preview.dto';
import { InviteTokenDto } from '~/modules/users/presentation/http/dto/invite-token.dto';
import { RegistrationResultDto } from '~/modules/users/presentation/http/dto/registration-result.dto';
import { RegistrationDto } from '~/modules/users/presentation/http/dto/registration.dto';
import { CheckInviteSwagger } from '~/modules/users/presentation/http/swagger/check-invite.swagger';
import { RegisterSwagger } from '~/modules/users/presentation/http/swagger/register.swagger';

/** Открытые эндпоинты: по ссылке приходит человек без учётной записи. Токен — всегда в теле. */
@ApiTags('Registration')
@Controller('registration')
@Public()
@AuthRateLimit()
export class RegistrationController implements IRegistrationControllerPort {
  constructor(
    private readonly checkInviteUseCase: CheckInviteUseCase,
    private readonly registerByInviteUseCase: RegisterByInviteUseCase,
  ) {}

  @Post('check')
  @HttpCode(HttpStatus.OK)
  @CheckInviteSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: InvitePreviewDto })
  check(@Body() { token }: InviteTokenDto): Promise<InvitePreviewType> {
    return this.checkInviteUseCase.execute(token);
  }

  @Post()
  @RegisterSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: RegistrationResultDto })
  async register(
    @Body() body: RegistrationDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RegistrationResultType> {
    const result = await this.registerByInviteUseCase.execute(body);

    setLogComment(response, `Регистрация: ${result.login}`);

    return result;
  }
}
