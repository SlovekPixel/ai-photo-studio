import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { CreatedInviteType, InvitesListType } from 'types/users';
import { IsAdmin } from '~/core/auth/presentation/http/decorators/is-admin.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import type { IInvitesControllerPort } from '~/modules/users/application/port/invites.controller.port';
import { CreateInviteUseCase } from '~/modules/users/application/use-cases/create-invite.use-case';
import { GetInvitesUseCase } from '~/modules/users/application/use-cases/get-invites.use-case';
import { RevokeInviteUseCase } from '~/modules/users/application/use-cases/revoke-invite.use-case';
import { CreateInviteDto } from '~/modules/users/presentation/http/dto/create-invite.dto';
import { CreatedInviteDto } from '~/modules/users/presentation/http/dto/created-invite.dto';
import { InviteLoginParamDto } from '~/modules/users/presentation/http/dto/invite-login-param.dto';
import { InvitesListDto } from '~/modules/users/presentation/http/dto/invites-list.dto';
import { CreateInviteSwagger } from '~/modules/users/presentation/http/swagger/create-invite.swagger';
import { GetInvitesSwagger } from '~/modules/users/presentation/http/swagger/get-invites.swagger';
import { RevokeInviteSwagger } from '~/modules/users/presentation/http/swagger/revoke-invite.swagger';

@ApiTags('Users')
@Controller('invites')
@IsAdmin()
export class InvitesController implements IInvitesControllerPort {
  constructor(
    private readonly getInvitesUseCase: GetInvitesUseCase,
    private readonly createInviteUseCase: CreateInviteUseCase,
    private readonly revokeInviteUseCase: RevokeInviteUseCase,
  ) {}

  @Get()
  @GetInvitesSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: InvitesListDto })
  getInvites(): Promise<InvitesListType> {
    return this.getInvitesUseCase.execute();
  }

  @Post()
  @CreateInviteSwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: CreatedInviteDto })
  async create(
    @Body() body: CreateInviteDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CreatedInviteType> {
    const created = await this.createInviteUseCase.execute(body);

    // токен в журнал не пишем: это секрет
    setLogComment(response, `Ссылка-приглашение: ${created.invite.login}`);

    return created;
  }

  @Delete(':login')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RevokeInviteSwagger()
  async revoke(
    @Param() { login }: InviteLoginParamDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.revokeInviteUseCase.execute(login);

    setLogComment(response, `Отзыв ссылки: ${login}`);
  }
}
