export const PASSWORD_HASHER_PORT = Symbol('IPasswordHasherPort');

/** Хэширование паролей. Алгоритм и его параметры записываются в саму строку хэша. */
export interface IPasswordHasherPort {
  hash(password: string): Promise<string>;
  /** false и для неверного пароля, и для битого хэша. */
  verify(password: string, passwordHash: string): Promise<boolean>;
  /** Хэш посчитан со старыми (более слабыми) параметрами — его стоит пересчитать при входе. */
  needsRehash(passwordHash: string): boolean;
}
