import { Module } from '@nestjs/common';
import { AccountsModule } from '~/core/accounts/accounts.module';
import { AuthModule } from '~/core/auth/auth.module';
import { ConfigModule } from '~/core/config/config.module';
import { RedisModule } from '~/core/redis/redis.module';
import { GenerationsModule } from '~/modules/generations/generations.module';
import { INVITE_STORE_PORT } from '~/modules/users/application/ports/invite-store.port';
import { CheckInviteUseCase } from '~/modules/users/application/use-cases/check-invite.use-case';
import { CreateInviteUseCase } from '~/modules/users/application/use-cases/create-invite.use-case';
import { DeleteUserUseCase } from '~/modules/users/application/use-cases/delete-user.use-case';
import { DisableUserUseCase } from '~/modules/users/application/use-cases/disable-user.use-case';
import { EnableUserUseCase } from '~/modules/users/application/use-cases/enable-user.use-case';
import { GetInvitesUseCase } from '~/modules/users/application/use-cases/get-invites.use-case';
import { GetUsersUseCase } from '~/modules/users/application/use-cases/get-users.use-case';
import { RegisterByInviteUseCase } from '~/modules/users/application/use-cases/register-by-invite.use-case';
import { RevokeInviteUseCase } from '~/modules/users/application/use-cases/revoke-invite.use-case';
import { RedisInviteStoreAdapter } from '~/modules/users/infrastructure/adapters/redis-invite-store.adapter';
import { InvitesController } from '~/modules/users/presentation/http/invites.controller';
import { RegistrationController } from '~/modules/users/presentation/http/registration.controller';
import { UsersController } from '~/modules/users/presentation/http/users.controller';

/**
 * Управление пользователями (только администратор) и регистрация по ссылке-приглашению.
 * Учётные записи — из core/accounts, ссылки — в Redis, сессии обрывает core/auth,
 * генерации заблокированного или удалённого пользователя останавливает modules/generations.
 */
@Module({
  imports: [ConfigModule, RedisModule, AccountsModule, AuthModule, GenerationsModule],
  controllers: [UsersController, InvitesController, RegistrationController],
  providers: [
    GetUsersUseCase,
    DisableUserUseCase,
    EnableUserUseCase,
    DeleteUserUseCase,
    GetInvitesUseCase,
    CreateInviteUseCase,
    RevokeInviteUseCase,
    CheckInviteUseCase,
    RegisterByInviteUseCase,
    { provide: INVITE_STORE_PORT, useClass: RedisInviteStoreAdapter },
  ],
})
export class UsersModule {}
