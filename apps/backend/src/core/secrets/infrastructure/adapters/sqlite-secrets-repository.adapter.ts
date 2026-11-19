import type { StatementSync } from 'node:sqlite';
import { Injectable } from '@nestjs/common';
import { INTEGRATIONS, type IntegrationName } from 'constants/settings';
import { z } from 'zod';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import type { ISecretsRepositoryPort } from '~/core/secrets/application/ports/secrets-repository.port';
import type { StoredSecretType } from '~/core/secrets/domain/types/integration-secret.type';

const secretRowSchema = z.object({
  name: z.enum(INTEGRATIONS),
  value: z.string().nullable(),
  updated_at: z.number(),
  updated_by: z.string(),
});

const toSecret = (row: unknown): StoredSecretType => {
  const secret = secretRowSchema.parse(row);

  return {
    name: secret.name,
    encrypted: secret.value,
    updatedAt: new Date(secret.updated_at),
    updatedBy: secret.updated_by,
  };
};

/** Таблица integration_secrets: по строке на сервис, value — шифротекст или NULL. */
@Injectable()
export class SqliteSecretsRepositoryAdapter implements ISecretsRepositoryPort {
  private readonly selectStatement: StatementSync;
  private readonly selectAllStatement: StatementSync;
  private readonly upsertStatement: StatementSync;

  constructor(database: SqliteDatabase) {
    this.selectStatement = database.prepare('SELECT * FROM integration_secrets WHERE name = :name');
    this.selectAllStatement = database.prepare('SELECT * FROM integration_secrets ORDER BY name');
    this.upsertStatement = database.prepare(`
      INSERT INTO integration_secrets (name, value, updated_at, updated_by)
      VALUES (:name, :value, :updatedAt, :updatedBy)
      ON CONFLICT (name) DO UPDATE SET
        value = excluded.value, updated_at = excluded.updated_at, updated_by = excluded.updated_by
    `);
  }

  async find(name: IntegrationName): Promise<StoredSecretType | null> {
    const row = this.selectStatement.get({ name });

    return row === undefined ? null : toSecret(row);
  }

  async findAll(): Promise<StoredSecretType[]> {
    return this.selectAllStatement.all().map(toSecret);
  }

  async save(secret: StoredSecretType): Promise<void> {
    this.upsertStatement.run({
      name: secret.name,
      value: secret.encrypted,
      updatedAt: secret.updatedAt.getTime(),
      updatedBy: secret.updatedBy,
    });
  }
}
