import type {
  AccessTokenPayloadType,
  RefreshTokenPayloadType,
} from '~/core/auth/domain/types/token-payload.type';

export const TOKEN_PORT = Symbol('ITokenPort');

/** Подпись и проверка токенов. Сейчас JWT (HS256), формат скрыт от use-case. */
export interface ITokenPort {
  signAccess(payload: AccessTokenPayloadType, expiresAt: Date): Promise<string>;
  signRefresh(payload: RefreshTokenPayloadType, expiresAt: Date): Promise<string>;
  /** Payload или null, если подпись неверна, токен истёк или имеет чужую форму. */
  verifyAccess(token: string): Promise<AccessTokenPayloadType | null>;
  verifyRefresh(token: string): Promise<RefreshTokenPayloadType | null>;
}
