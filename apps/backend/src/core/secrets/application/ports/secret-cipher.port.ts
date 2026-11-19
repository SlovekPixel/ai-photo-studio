export const SECRET_CIPHER_PORT = Symbol('ISecretCipherPort');

/**
 * Шифрование ключей сервисов перед записью в БД. context привязывает шифротекст к месту:
 * ключ Comfy, переписанный в строку Яндекс Диска, не расшифруется.
 */
export interface ISecretCipherPort {
  encrypt(plain: string, context: string): string;
  /** null — не расшифровывается: другой ключ шифрования или данные испорчены. */
  decrypt(encrypted: string, context: string): string | null;
}
