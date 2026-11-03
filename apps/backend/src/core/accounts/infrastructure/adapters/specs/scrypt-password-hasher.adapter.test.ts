import { describe, expect, it } from 'vitest';
import { ScryptPasswordHasherAdapter } from '~/core/accounts/infrastructure/adapters/scrypt-password-hasher.adapter';
import { createLegacyPasswordHash } from '~/shared/test-utils/create-legacy-password-hash';

describe('ScryptPasswordHasherAdapter', () => {
  const hasher = new ScryptPasswordHasherAdapter();

  it('Должен принимать верный пароль и отклонять неверный', async () => {
    const hash = await hasher.hash('correct horse');

    await expect(hasher.verify('correct horse', hash)).resolves.toBe(true);
    await expect(hasher.verify('correct horse ', hash)).resolves.toBe(false);
    await expect(hasher.verify('Correct horse', hash)).resolves.toBe(false);
  });

  it('Должен хранить параметры и соль в хэше и не повторять хэш для одного пароля', async () => {
    const first = await hasher.hash('пароль-на-русском');
    const second = await hasher.hash('пароль-на-русском');

    expect(first).toMatch(/^scrypt\$32768\$8\$3\$[\w+/=]+\$[\w+/=]+$/);
    expect(first).not.toBe(second);
    await expect(hasher.verify('пароль-на-русском', second)).resolves.toBe(true);
  });

  it('Должен считать одинаковыми разные юникод-формы одного пароля', async () => {
    const composed = 'й'.normalize('NFC');
    const decomposed = 'й'.normalize('NFD');

    await expect(hasher.verify(decomposed, await hasher.hash(composed))).resolves.toBe(true);
  });

  it('Должен проверять хэши со старыми параметрами и просить их пересчитать', async () => {
    const legacy = createLegacyPasswordHash('old-password');

    await expect(hasher.verify('old-password', legacy)).resolves.toBe(true);
    expect(hasher.needsRehash(legacy)).toBe(true);
    expect(hasher.needsRehash(await hasher.hash('old-password'))).toBe(false);
    expect(hasher.needsRehash('broken')).toBe(true);
  });

  it.each(['', 'plain-text', 'bcrypt$10$abc$def', 'scrypt$0$8$1$c2FsdA==$a2V5'])(
    'Должен отвечать false на битый хэш %j, а не падать',
    async (brokenHash) => {
      await expect(hasher.verify('password', brokenHash)).resolves.toBe(false);
    },
  );
});
