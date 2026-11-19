import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import { IntegrationSecretsService } from '~/core/secrets/application/services/integration-secrets.service';
import { AesGcmSecretCipherAdapter } from '~/core/secrets/infrastructure/adapters/aes-gcm-secret-cipher.adapter';
import { SqliteSecretsRepositoryAdapter } from '~/core/secrets/infrastructure/adapters/sqlite-secrets-repository.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';
import type { ConfigSchemaType } from '~/core/config/domain/schemas/config.schema';

describe('IntegrationSecretsService', () => {
  let database: SqliteDatabase;

  const createService = async (env: Partial<ConfigSchemaType> = {}) => {
    const config = createConfigStub(env);
    const service = new IntegrationSecretsService(
      new SqliteSecretsRepositoryAdapter(database),
      new AesGcmSecretCipherAdapter(config),
      config,
    );
    await service.onModuleInit();

    return service;
  };

  const storedValues = () =>
    database.prepare('SELECT name, value FROM integration_secrets ORDER BY name').all() as {
      name: string;
      value: string | null;
    }[];

  beforeEach(() => {
    database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
  });

  afterEach(() => {
    database.onModuleDestroy();
  });

  it('Должен хранить ключ зашифрованным и отдавать его только серверу', async () => {
    const secrets = await createService();

    const info = await secrets.set('comfyui', 'comfy-secret', 'admin');

    expect(info).toEqual({
      name: 'comfyui',
      configured: true,
      updatedAt: expect.any(Date),
      updatedBy: 'admin',
    });
    await expect(secrets.get('comfyui')).resolves.toBe('comfy-secret');
    expect(storedValues()).toEqual([{ name: 'comfyui', value: expect.stringMatching(/^v1:/) }]);
    expect(JSON.stringify(storedValues())).not.toContain('comfy-secret');
    // после рестарта — тот же ключ из БД
    await expect((await createService()).get('comfyui')).resolves.toBe('comfy-secret');
  });

  it('Должен описывать ключи без самих ключей', async () => {
    const secrets = await createService();
    await secrets.set('yandex-disk', 'disk-secret', 'admin');

    const described = await secrets.describe();

    expect(described).toEqual([
      { name: 'comfyui', configured: false, updatedAt: null, updatedBy: null },
      { name: 'yandex-disk', configured: true, updatedAt: expect.any(Date), updatedBy: 'admin' },
    ]);
    expect(JSON.stringify(described)).not.toContain('disk-secret');
  });

  it('Должен удалять ключ', async () => {
    const secrets = await createService();
    await secrets.set('comfyui', 'comfy-secret', 'admin');

    await expect(secrets.remove('comfyui', 'admin')).resolves.toMatchObject({
      configured: false,
      updatedBy: 'admin',
    });
    await expect(secrets.get('comfyui')).resolves.toBeNull();
    expect(storedValues()).toEqual([{ name: 'comfyui', value: null }]);
  });

  it('Должен один раз переносить ключи из устаревших переменных .env', async () => {
    const env = { COMFYUI_API_KEY: 'from-env', YANDEX_DISK_TOKEN: 'disk-from-env' };
    const secrets = await createService(env);

    await expect(secrets.get('comfyui')).resolves.toBe('from-env');
    await expect(secrets.get('yandex-disk')).resolves.toBe('disk-from-env');
    expect((await secrets.describe())[0]).toMatchObject({ updatedBy: '.env' });

    // заменённый и удалённый на сайте ключ .env больше не перекрывает
    await secrets.set('comfyui', 'from-settings', 'admin');
    await secrets.remove('yandex-disk', 'admin');
    const restarted = await createService(env);
    await expect(restarted.get('comfyui')).resolves.toBe('from-settings');
    await expect(restarted.get('yandex-disk')).resolves.toBeNull();
  });

  it('Должен считать ключ незаданным, если сменили ключ шифрования', async () => {
    await (await createService()).set('comfyui', 'comfy-secret', 'admin');

    const secrets = await createService({
      SETTINGS_ENCRYPTION_KEY: 'another-settings-encryption-key-0123456789',
    });

    await expect(secrets.get('comfyui')).resolves.toBeNull();
    expect((await secrets.describe())[0]).toMatchObject({ configured: false, updatedBy: 'admin' });
    // заново заданный ключ работает
    await secrets.set('comfyui', 'new-secret', 'admin');
    await expect(secrets.get('comfyui')).resolves.toBe('new-secret');
  });
});
