import { Injectable } from '@nestjs/common';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';

import type {
  AdminCredentialRecordType,
  IAdminCredentialsPort,
} from '~/core/auth/application/ports/admin-credentials.port';

@Injectable()
export class SqliteAdminCredentialsAdapter implements IAdminCredentialsPort {
  constructor(private readonly database: SqliteDatabase) {}

  find(login: string): AdminCredentialRecordType | undefined {
    return this.database
      .prepare(
        'SELECT password_hash AS passwordHash, revision FROM admin_credentials WHERE login = ?',
      )
      .get(login) as AdminCredentialRecordType | undefined;
  }

  replace(
    login: string,
    previous: string | undefined,
    credential: AdminCredentialRecordType,
  ): boolean {
    const { passwordHash, revision } = credential;
    const result =
      previous === undefined
        ? this.database
            .prepare(
              'INSERT INTO admin_credentials (login, password_hash, revision) VALUES (?, ?, ?) ON CONFLICT(login) DO NOTHING',
            )
            .run(login, passwordHash, revision)
        : this.database
            .prepare(
              'UPDATE admin_credentials SET password_hash = ?, revision = ? WHERE login = ? AND revision = ?',
            )
            .run(passwordHash, revision, login, previous);

    return Number(result.changes) === 1;
  }
}
