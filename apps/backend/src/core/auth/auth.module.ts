import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AccountsModule } from '~/core/accounts/accounts.module';
import { ADMIN_CREDENTIALS_PORT } from '~/core/auth/application/ports/admin-credentials.port';
import { AUTH_PROVIDER_PORT } from '~/core/auth/application/ports/auth-provider.port';
import { IP_FAILURES_STORE_PORT } from '~/core/auth/application/ports/ip-failures-store.port';
import { SESSION_STORE_PORT } from '~/core/auth/application/ports/session-store.port';
import { TOKEN_PORT } from '~/core/auth/application/ports/token.port';
import { AdminPasswordService } from '~/core/auth/application/services/admin-password.service';
import { SqliteAdminCredentialsAdapter } from '~/core/auth/infrastructure/adapters/sqlite-admin-credentials.adapter';
import { DatabaseModule } from '~/core/database/database.module';
import { AuthTokensService } from '~/core/auth/application/services/auth-tokens.service';
import { IpBlockService } from '~/core/auth/application/services/ip-block.service';
import { SessionService } from '~/core/auth/application/services/session.service';
import { AuthenticateUseCase } from '~/core/auth/application/use-cases/authenticate.use-case';
import { CheckUserActiveUseCase } from '~/core/auth/application/use-cases/check-user-active.use-case';
import { LoginUseCase } from '~/core/auth/application/use-cases/login.use-case';
import { LogoutUseCase } from '~/core/auth/application/use-cases/logout.use-case';
import { RefreshUseCase } from '~/core/auth/application/use-cases/refresh.use-case';
import { RevokeUserSessionsUseCase } from '~/core/auth/application/use-cases/revoke-user-sessions.use-case';
import { AccountsAuthProviderAdapter } from '~/core/auth/infrastructure/adapters/accounts-auth-provider.adapter';
import { InMemoryIpFailuresStoreAdapter } from '~/core/auth/infrastructure/adapters/in-memory-ip-failures-store.adapter';
import { JwtTokenAdapter } from '~/core/auth/infrastructure/adapters/jwt-token.adapter';
import { RedisSessionStoreAdapter } from '~/core/auth/infrastructure/adapters/redis-session-store.adapter';
import { AuthController } from '~/core/auth/presentation/http/auth.controller';
import { ConfigModule } from '~/core/config/config.module';
import { RedisModule } from '~/core/redis/redis.module';

@Module({
  imports: [
    ConfigModule,
    AccountsModule,
    DatabaseModule,
    // сессии — в Redis
    RedisModule,
    // секреты и сроки JwtTokenAdapter передаёт сам: у access и refresh они разные
    JwtModule.register({}),
  ],
  controllers: [AuthController],
  providers: [
    { provide: ADMIN_CREDENTIALS_PORT, useClass: SqliteAdminCredentialsAdapter },
    AdminPasswordService,
    SessionService,
    AuthTokensService,
    IpBlockService,
    LoginUseCase,
    RefreshUseCase,
    LogoutUseCase,
    AuthenticateUseCase,
    RevokeUserSessionsUseCase,
    CheckUserActiveUseCase,
    { provide: AUTH_PROVIDER_PORT, useClass: AccountsAuthProviderAdapter },
    { provide: SESSION_STORE_PORT, useClass: RedisSessionStoreAdapter },
    { provide: TOKEN_PORT, useClass: JwtTokenAdapter },
    { provide: IP_FAILURES_STORE_PORT, useClass: InMemoryIpFailuresStoreAdapter },
  ],
  exports: [
    AdminPasswordService,
    // нужны глобальным IpBlockGuard и AccessAuthGuard в AppModule
    AuthenticateUseCase,
    IpBlockService,
    // modules/users обрывает сессии при блокировке и удалении пользователя
    RevokeUserSessionsUseCase,
    // modules/generations перепроверяет владельца, когда генерация уже записана
    CheckUserActiveUseCase,
  ],
})
export class AuthModule {}
