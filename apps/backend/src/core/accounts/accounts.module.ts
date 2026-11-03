import { Module } from '@nestjs/common';
import { ACCOUNTS_REPOSITORY_PORT } from '~/core/accounts/application/ports/accounts-repository.port';
import { PASSWORD_HASHER_PORT } from '~/core/accounts/application/ports/password-hasher.port';
import { ScryptPasswordHasherAdapter } from '~/core/accounts/infrastructure/adapters/scrypt-password-hasher.adapter';
import { SqliteAccountsRepositoryAdapter } from '~/core/accounts/infrastructure/adapters/sqlite-accounts-repository.adapter';
import { DatabaseModule } from '~/core/database/database.module';

/**
 * Учётные записи пользователей — общее хранилище для двух контекстов:
 * core/auth проверяет по нему вход, modules/users управляет записями.
 */
@Module({
  imports: [DatabaseModule],
  providers: [
    { provide: ACCOUNTS_REPOSITORY_PORT, useClass: SqliteAccountsRepositoryAdapter },
    { provide: PASSWORD_HASHER_PORT, useClass: ScryptPasswordHasherAdapter },
  ],
  exports: [ACCOUNTS_REPOSITORY_PORT, PASSWORD_HASHER_PORT],
})
export class AccountsModule {}
