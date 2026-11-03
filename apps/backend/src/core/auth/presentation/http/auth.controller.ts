import { Body, Controller, Get, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { AuthSessionType, AuthUserType } from 'types/auth';
import type { IAuthControllerPort } from '~/core/auth/application/port/auth.controller.port';
import { LoginUseCase } from '~/core/auth/application/use-cases/login.use-case';
import { LogoutUseCase } from '~/core/auth/application/use-cases/logout.use-case';
import { RefreshUseCase } from '~/core/auth/application/use-cases/refresh.use-case';
import type { AuthResultType } from '~/core/auth/domain/types/auth-result.type';
import {
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_OPTIONS,
} from '~/core/auth/presentation/http/constants/refresh-cookie';
import { CurrentUser } from '~/core/auth/presentation/http/decorators/current-user.decorator';
import { Public } from '~/core/auth/presentation/http/decorators/public.decorator';
import { RefreshToken } from '~/core/auth/presentation/http/decorators/refresh-token.decorator';
import { AuthSessionDto } from '~/core/auth/presentation/http/dto/auth-session.dto';
import { AuthUserDto } from '~/core/auth/presentation/http/dto/auth-user.dto';
import { LoginDto } from '~/core/auth/presentation/http/dto/login.dto';
import { ActivitySwagger } from '~/core/auth/presentation/http/swagger/activity.swagger';
import { GetMeSwagger } from '~/core/auth/presentation/http/swagger/get-me.swagger';
import { LoginSwagger } from '~/core/auth/presentation/http/swagger/login.swagger';
import { LogoutSwagger } from '~/core/auth/presentation/http/swagger/logout.swagger';
import { RefreshSwagger } from '~/core/auth/presentation/http/swagger/refresh.swagger';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import { AuthRateLimit } from '~/core/rate-limit/presentation/http/decorators/auth-rate-limit.decorator';
import { ClientIp } from '~/shared/http/client-ip.decorator';

/** Refresh-токен уходит только в httpOnly cookie, в тело ответа — access и данные сессии. */
const sendSession = (
  response: Response,
  { user, accessToken, refreshToken, sessionExpiresAt }: AuthResultType,
): AuthSessionType => {
  response.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...REFRESH_COOKIE_OPTIONS,
    expires: sessionExpiresAt,
  });

  return { accessToken, user, sessionExpiresAt: sessionExpiresAt.toISOString() };
};

const clearRefreshCookie = (response: Response) =>
  response.clearCookie(REFRESH_COOKIE_NAME, REFRESH_COOKIE_OPTIONS);

@ApiTags('Auth')
@Controller('auth')
export class AuthController implements IAuthControllerPort {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshUseCase: RefreshUseCase,
    private readonly logoutUseCase: LogoutUseCase,
  ) {}

  @Public()
  @AuthRateLimit()
  @Post('login')
  @LoginSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: AuthSessionDto })
  async login(
    @Body() body: LoginDto,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionType> {
    const result = await this.loginUseCase.execute(body, { ip });

    setLogComment(response, `Вход: ${result.user.login}`);

    return sendSession(response, result);
  }

  @Public()
  @Post('refresh')
  @RefreshSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: AuthSessionDto })
  async refresh(
    @RefreshToken() refreshToken: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionType> {
    try {
      return sendSession(response, await this.refreshUseCase.execute(refreshToken));
    } catch (error) {
      // недействительный refresh-токен браузеру больше не нужен
      clearRefreshCookie(response);
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @LogoutSwagger()
  async logout(
    @RefreshToken() refreshToken: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.logoutUseCase.execute(refreshToken);

    clearRefreshCookie(response);
    setLogComment(response, 'Выход');
  }

  @Post('activity')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ActivitySwagger()
  activity(): void {
    // тело не нужно: AccessAuthGuard уже продлил сессию, как и на любом защищённом запросе
  }

  @Get('me')
  @GetMeSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: AuthUserDto })
  me(@CurrentUser() user: AuthUserType): AuthUserType {
    return user;
  }
}
