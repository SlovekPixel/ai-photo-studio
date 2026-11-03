import type { InviteRecordType } from '~/modules/users/domain/types/invite-record.type';

export const INVITE_STORE_PORT = Symbol('IInviteStorePort');

/** Чем закончилась попытка сохранить ссылку. */
export type InviteCreateResultType = 'created' | 'login-taken' | 'limit-reached';

/**
 * Ссылки-приглашения. Хранилище само удаляет их в expiresAt, поэтому истёкшая ссылка
 * ниоткуда не находится. Ники сравниваются без учёта регистра.
 */
export interface IInviteStorePort {
  /**
   * Сохраняет ссылку, если на этот ник действующей ещё нет и действующих меньше maxActive.
   * Проверка и запись — одна операция: параллельные запросы не обойдут ни одно из условий.
   */
  create(
    invite: InviteRecordType,
    token: string,
    maxActive: number,
  ): Promise<InviteCreateResultType>;
  /** Действующие ссылки, старые первыми. */
  findAll(): Promise<InviteRecordType[]>;
  findByToken(token: string): Promise<InviteRecordType | null>;
  /** Забирает ссылку: по тому же токену второй раз уже ничего не вернётся. */
  consume(token: string): Promise<InviteRecordType | null>;
  /** false — действующей ссылки на этот ник не было. */
  revoke(login: string): Promise<boolean>;
}
