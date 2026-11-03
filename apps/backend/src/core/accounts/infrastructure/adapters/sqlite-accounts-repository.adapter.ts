import { randomUUID } from 'node:crypto';
import type { StatementSync } from 'node:sqlite';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { IAccountsRepositoryPort } from '~/core/accounts/application/ports/accounts-repository.port';
import type { AccountType, NewAccountType } from '~/core/accounts/domain/types/account.type';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';

const accountRowSchema = z.object({
  id: z.string(),
  login: z.string(),
  description: z.string(),
  password_hash: z.string(),
  created_at: z.number(),
  last_login_at: z.number().nullable(),
  disabled_at: z.number().nullable(),
});

const countRowSchema = z.object({ total: z.number() });

const toDate = (epochMs: number | null) => (epochMs === null ? null : new Date(epochMs));

const toAccount = (row: unknown): AccountType => {
  const account = accountRowSchema.parse(row);

  return {
    id: account.id,
    login: account.login,
    description: account.description,
    passwordHash: account.password_hash,
    createdAt: new Date(account.created_at),
    lastLoginAt: toDate(account.last_login_at),
    disabledAt: toDate(account.disabled_at),
  };
};

const toAccountOrNull = (row: unknown) => (row === undefined ? null : toAccount(row));

/** Таблица users в SQLite. Ник уникален без учёта регистра (COLLATE NOCASE). */
@Injectable()
export class SqliteAccountsRepositoryAdapter implements IAccountsRepositoryPort {
  private readonly selectAllStatement: StatementSync;
  private readonly selectByIdStatement: StatementSync;
  private readonly selectByLoginStatement: StatementSync;
  private readonly countStatement: StatementSync;
  private readonly insertStatement: StatementSync;
  private readonly updateDisabledAtStatement: StatementSync;
  private readonly updateLastLoginAtStatement: StatementSync;
  private readonly updatePasswordHashStatement: StatementSync;
  private readonly deleteStatement: StatementSync;

  constructor(database: SqliteDatabase) {
    this.selectAllStatement = database.prepare('SELECT * FROM users ORDER BY created_at, rowid');
    this.selectByIdStatement = database.prepare('SELECT * FROM users WHERE id = :id');
    // сравнение по COLLATE NOCASE из определения колонки
    this.selectByLoginStatement = database.prepare('SELECT * FROM users WHERE login = :login');
    this.countStatement = database.prepare('SELECT count(*) AS total FROM users');
    // занятый ник — не исключение, а пустой результат: решение принимает use-case
    this.insertStatement = database.prepare(`
      INSERT INTO users (id, login, description, password_hash, created_at)
      VALUES (:id, :login, :description, :passwordHash, :createdAt)
      ON CONFLICT (login) DO NOTHING
      RETURNING *
    `);
    this.updateDisabledAtStatement = database.prepare(
      'UPDATE users SET disabled_at = :disabledAt WHERE id = :id RETURNING *',
    );
    this.updateLastLoginAtStatement = database.prepare(
      'UPDATE users SET last_login_at = :lastLoginAt WHERE id = :id',
    );
    this.updatePasswordHashStatement = database.prepare(
      'UPDATE users SET password_hash = :passwordHash WHERE id = :id',
    );
    this.deleteStatement = database.prepare('DELETE FROM users WHERE id = :id');
  }

  async findAll(): Promise<AccountType[]> {
    return this.selectAllStatement.all().map(toAccount);
  }

  async findById(id: string): Promise<AccountType | null> {
    return toAccountOrNull(this.selectByIdStatement.get({ id }));
  }

  async findByLogin(login: string): Promise<AccountType | null> {
    return toAccountOrNull(this.selectByLoginStatement.get({ login }));
  }

  async count(): Promise<number> {
    return countRowSchema.parse(this.countStatement.get()).total;
  }

  async create({ login, description, passwordHash }: NewAccountType): Promise<AccountType | null> {
    return toAccountOrNull(
      this.insertStatement.get({
        id: randomUUID(),
        login,
        description,
        passwordHash,
        createdAt: Date.now(),
      }),
    );
  }

  async setDisabledAt(id: string, disabledAt: Date | null): Promise<AccountType | null> {
    return toAccountOrNull(
      this.updateDisabledAtStatement.get({ id, disabledAt: disabledAt?.getTime() ?? null }),
    );
  }

  async setLastLoginAt(id: string, lastLoginAt: Date): Promise<void> {
    this.updateLastLoginAtStatement.run({ id, lastLoginAt: lastLoginAt.getTime() });
  }

  async setPasswordHash(id: string, passwordHash: string): Promise<void> {
    this.updatePasswordHashStatement.run({ id, passwordHash });
  }

  async delete(id: string): Promise<boolean> {
    return Number(this.deleteStatement.run({ id }).changes) > 0;
  }
}
