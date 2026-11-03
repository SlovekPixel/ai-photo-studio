import { z } from 'zod';
import type { IValidatedConfigPort } from '~/core/config/application/ports/validated-config.port';
import { findProductionConfigProblems } from '~/core/config/domain/rules/production-config.rule';
import { configSchema, type ConfigSchemaType } from '~/core/config/domain/schemas/config.schema';

interface ConfigAdapterOptionsType {
  /** В production дополнительно запрещены небезопасные дефолты (admin/admin). */
  production?: boolean;
}

/** Валидирует env один раз при старте: при ошибке приложение падает сразу, а не на первом запросе. */
export class ZodValidatedConfigAdapter implements IValidatedConfigPort {
  private readonly config: ConfigSchemaType;

  constructor(
    env: Record<string, string | undefined>,
    { production = false }: ConfigAdapterOptionsType = {},
  ) {
    const result = configSchema.safeParse(env);

    if (!result.success)
      throw new Error(`Некорректные переменные окружения:\n${z.prettifyError(result.error)}`);

    const problems = production ? findProductionConfigProblems(result.data) : [];

    if (problems.length > 0)
      throw new Error(
        `Небезопасные переменные окружения для production:\n${problems.map((problem) => `✖ ${problem}`).join('\n')}`,
      );

    this.config = result.data;
  }

  get<T extends keyof ConfigSchemaType>(key: T): ConfigSchemaType[T] {
    return this.config[key];
  }
}
