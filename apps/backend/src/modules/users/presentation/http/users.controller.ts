import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { UsersListType, UserType } from 'types/users';
import { IsAdmin } from '~/core/auth/presentation/http/decorators/is-admin.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import type { IUsersControllerPort } from '~/modules/users/application/port/users.controller.port';
import { DeleteUserUseCase } from '~/modules/users/application/use-cases/delete-user.use-case';
import { DisableUserUseCase } from '~/modules/users/application/use-cases/disable-user.use-case';
import { EnableUserUseCase } from '~/modules/users/application/use-cases/enable-user.use-case';
import { GetUsersUseCase } from '~/modules/users/application/use-cases/get-users.use-case';
import { UserIdParamDto } from '~/modules/users/presentation/http/dto/user-id-param.dto';
import { UserDto } from '~/modules/users/presentation/http/dto/user.dto';
import { UsersListDto } from '~/modules/users/presentation/http/dto/users-list.dto';
import { DeleteUserSwagger } from '~/modules/users/presentation/http/swagger/delete-user.swagger';
import { DisableUserSwagger } from '~/modules/users/presentation/http/swagger/disable-user.swagger';
import { EnableUserSwagger } from '~/modules/users/presentation/http/swagger/enable-user.swagger';
import { GetUsersSwagger } from '~/modules/users/presentation/http/swagger/get-users.swagger';

@ApiTags('Users')
@Controller('users')
@IsAdmin()
export class UsersController implements IUsersControllerPort {
  constructor(
    private readonly getUsersUseCase: GetUsersUseCase,
    private readonly disableUserUseCase: DisableUserUseCase,
    private readonly enableUserUseCase: EnableUserUseCase,
    private readonly deleteUserUseCase: DeleteUserUseCase,
  ) {}

  @Get()
  @GetUsersSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: UsersListDto })
  getUsers(): Promise<UsersListType> {
    return this.getUsersUseCase.execute();
  }

  @Post(':id/disable')
  @HttpCode(HttpStatus.OK)
  @DisableUserSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: UserDto })
  async disable(
    @Param() { id }: UserIdParamDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserType> {
    const user = await this.disableUserUseCase.execute(id);

    setLogComment(response, `Блокировка: ${user.login}`);

    return user;
  }

  @Post(':id/enable')
  @HttpCode(HttpStatus.OK)
  @EnableUserSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: UserDto })
  async enable(
    @Param() { id }: UserIdParamDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserType> {
    const user = await this.enableUserUseCase.execute(id);

    setLogComment(response, `Разблокировка: ${user.login}`);

    return user;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @DeleteUserSwagger()
  async delete(
    @Param() { id }: UserIdParamDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const user = await this.deleteUserUseCase.execute(id);

    setLogComment(response, `Удаление: ${user.login}`);
  }
}
