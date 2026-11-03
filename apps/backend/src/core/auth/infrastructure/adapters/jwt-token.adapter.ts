import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { z } from 'zod';
import type { ITokenPort } from '~/core/auth/application/ports/token.port';
import {
  accessTokenPayloadSchema,
  refreshTokenPayloadSchema,
  type AccessTokenPayloadType,
  type RefreshTokenPayloadType,
} from '~/core/auth/domain/types/token-payload.type';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';

// Алгоритм зафиксирован и при проверке: токен с alg=none или другим алгоритмом не пройдёт
const ALGORITHM = 'HS256';

const toEpochSeconds = (date: Date) => Math.floor(date.getTime() / 1000);

/** Access и refresh подписываются разными секретами: один нельзя выдать за другой. */
@Injectable()
export class JwtTokenAdapter implements ITokenPort {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;

  constructor(
    private readonly jwt: JwtService,
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
  ) {
    this.accessSecret = config.get('JWT_ACCESS_SECRET');
    this.refreshSecret = config.get('JWT_REFRESH_SECRET');
  }

  signAccess(payload: AccessTokenPayloadType, expiresAt: Date): Promise<string> {
    return this.sign(payload, expiresAt, this.accessSecret);
  }

  signRefresh(payload: RefreshTokenPayloadType, expiresAt: Date): Promise<string> {
    return this.sign(payload, expiresAt, this.refreshSecret);
  }

  verifyAccess(token: string): Promise<AccessTokenPayloadType | null> {
    return this.verify(token, this.accessSecret, accessTokenPayloadSchema);
  }

  verifyRefresh(token: string): Promise<RefreshTokenPayloadType | null> {
    return this.verify(token, this.refreshSecret, refreshTokenPayloadSchema);
  }

  private sign(payload: object, expiresAt: Date, secret: string): Promise<string> {
    return this.jwt.signAsync(
      { ...payload, exp: toEpochSeconds(expiresAt) },
      { secret, algorithm: ALGORITHM },
    );
  }

  private async verify<T>(token: string, secret: string, schema: z.ZodType<T>): Promise<T | null> {
    try {
      const payload: unknown = await this.jwt.verifyAsync(token, {
        secret,
        algorithms: [ALGORITHM],
      });
      const result = schema.safeParse(payload);

      return result.success ? result.data : null;
    } catch {
      // неверная подпись, истёкший или битый токен — для вызывающего кода это одно и то же
      return null;
    }
  }
}
