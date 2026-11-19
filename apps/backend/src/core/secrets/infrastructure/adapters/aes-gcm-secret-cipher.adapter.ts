import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  type IValidatedConfigPort,
  VALIDATED_CONFIG_PORT,
} from '~/core/config/application/ports/validated-config.port';
import type { ISecretCipherPort } from '~/core/secrets/application/ports/secret-cipher.port';

const ALGORITHM = 'aes-256-gcm';
/** Формат записи: v1:<iv>:<тег>:<шифротекст>, части — base64url. Версия — на случай смены схемы. */
const VERSION = 'v1';
const IV_BYTES = 12;
const KEY_BYTES = 32;

const encode = (data: Buffer) => data.toString('base64url');
const decode = (text: string) => Buffer.from(text, 'base64url');

/**
 * AES-256-GCM: шифротекст нельзя ни прочитать, ни незаметно подменить. Ключ AES выводится через HKDF
 * из SETTINGS_ENCRYPTION_KEY — строки любой длины от 32 символов.
 */
@Injectable()
export class AesGcmSecretCipherAdapter implements ISecretCipherPort {
  private readonly key: Buffer;

  constructor(
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
  ) {
    this.key = Buffer.from(
      hkdfSync(
        'sha256',
        config.get('SETTINGS_ENCRYPTION_KEY'),
        'ai-photo-studio',
        'integration-secrets',
        KEY_BYTES,
      ),
    );
  }

  encrypt(plain: string, context: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    cipher.setAAD(Buffer.from(context, 'utf8'));
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);

    return [VERSION, encode(iv), encode(cipher.getAuthTag()), encode(data)].join(':');
  }

  decrypt(encrypted: string, context: string): string | null {
    const [version, iv, tag, data, ...rest] = encrypted.split(':');
    if (version !== VERSION || !iv || !tag || data === undefined || rest.length > 0) return null;

    try {
      const decipher = createDecipheriv(ALGORITHM, this.key, decode(iv));
      decipher.setAAD(Buffer.from(context, 'utf8'));
      decipher.setAuthTag(decode(tag));

      return Buffer.concat([decipher.update(decode(data)), decipher.final()]).toString('utf8');
    } catch {
      return null;
    }
  }
}
