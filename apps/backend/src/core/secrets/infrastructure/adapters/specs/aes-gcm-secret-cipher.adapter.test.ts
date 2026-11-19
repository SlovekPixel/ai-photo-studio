import { describe, expect, it } from 'vitest';
import { AesGcmSecretCipherAdapter } from '~/core/secrets/infrastructure/adapters/aes-gcm-secret-cipher.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const KEY = 'test-settings-encryption-key-0123456789abcdef';

const createCipher = (key = KEY) =>
  new AesGcmSecretCipherAdapter(createConfigStub({ SETTINGS_ENCRYPTION_KEY: key }));

describe('AesGcmSecretCipherAdapter', () => {
  it('Должен расшифровывать своё и не хранить ключ в открытом виде', () => {
    const cipher = createCipher();

    const encrypted = cipher.encrypt('comfyui-secret-key', 'comfyui');

    expect(encrypted).toMatch(/^v1:[\w-]+:[\w-]+:[\w-]+$/);
    expect(encrypted).not.toContain('comfyui-secret-key');
    expect(cipher.decrypt(encrypted, 'comfyui')).toBe('comfyui-secret-key');
    // тот же ключ шифруется каждый раз по-разному
    expect(cipher.encrypt('comfyui-secret-key', 'comfyui')).not.toBe(encrypted);
  });

  it('Должен не расшифровывать чужим ключом, в чужой строке и подменённое', () => {
    const encrypted = createCipher().encrypt('token', 'yandex-disk');
    const [version, iv, tag, data] = encrypted.split(':');
    const tampered = [version, iv, tag, `${data!.slice(0, -2)}AA`].join(':');

    expect(
      createCipher('another-settings-encryption-key-0123456789').decrypt(encrypted, 'yandex-disk'),
    ).toBeNull();
    expect(createCipher().decrypt(encrypted, 'comfyui')).toBeNull();
    expect(createCipher().decrypt(tampered, 'yandex-disk')).toBeNull();
    expect(createCipher().decrypt('plain-text', 'yandex-disk')).toBeNull();
  });
});
