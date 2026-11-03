import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { IPasswordHasherPort } from '~/core/accounts/application/ports/password-hasher.port';

interface ScryptParamsType {
  cost: number;
  blockSize: number;
  parallelization: number;
}

const ALGORITHM = 'scrypt';
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
// N = 2^15, r = 8, p = 3 — равноценная замена минимума OWASP (N = 2^17, p = 1) при 32 МиБ памяти
// вместо 128: перебор дорогой, а несколько входов подряд не съедают память сервера
const DEFAULT_PARAMS: ScryptParamsType = { cost: 2 ** 15, blockSize: 8, parallelization: 3 };

const deriveKey = (
  password: string,
  salt: Buffer,
  { cost, blockSize, parallelization }: ScryptParamsType,
) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(
      // один и тот же пароль, набранный в разных ОС, может прийти в разной юникод-форме
      password.normalize('NFKC'),
      salt,
      KEY_LENGTH,
      // по умолчанию maxmem = 32 МиБ — впритык для N = 2^15, даём запас
      { N: cost, r: blockSize, p: parallelization, maxmem: 128 * cost * blockSize * 2 },
      (error, key) => (error ? reject(error) : resolve(key)),
    );
  });

const parseHash = (passwordHash: string) => {
  const [algorithm, cost, blockSize, parallelization, salt, key] = passwordHash.split('$');
  if (algorithm !== ALGORITHM || !salt || !key) return null;

  const params = {
    cost: Number(cost),
    blockSize: Number(blockSize),
    parallelization: Number(parallelization),
  };
  if (!Object.values(params).every((value) => Number.isInteger(value) && value > 0)) return null;

  return { params, salt: Buffer.from(salt, 'base64'), key: Buffer.from(key, 'base64') };
};

/**
 * scrypt из node:crypto — без нативных зависимостей (Yarn не запускает install-скрипты пакетов).
 * Формат: scrypt$N$r$p$соль$ключ — параметры хранятся в хэше, их можно усилить без миграции.
 */
@Injectable()
export class ScryptPasswordHasherAdapter implements IPasswordHasherPort {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const key = await deriveKey(password, salt, DEFAULT_PARAMS);
    const { cost, blockSize, parallelization } = DEFAULT_PARAMS;

    return [
      ALGORITHM,
      cost,
      blockSize,
      parallelization,
      salt.toString('base64'),
      key.toString('base64'),
    ].join('$');
  }

  needsRehash(passwordHash: string): boolean {
    const params = parseHash(passwordHash)?.params;

    return (
      !params ||
      params.cost < DEFAULT_PARAMS.cost ||
      params.blockSize < DEFAULT_PARAMS.blockSize ||
      params.parallelization < DEFAULT_PARAMS.parallelization
    );
  }

  async verify(password: string, passwordHash: string): Promise<boolean> {
    const parsed = parseHash(passwordHash);
    if (!parsed || parsed.key.length !== KEY_LENGTH) return false;

    const key = await deriveKey(password, parsed.salt, parsed.params);

    return timingSafeEqual(key, parsed.key);
  }
}
