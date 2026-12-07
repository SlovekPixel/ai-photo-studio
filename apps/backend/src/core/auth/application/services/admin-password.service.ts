import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import {
  PASSWORD_HASHER_PORT,
  type IPasswordHasherPort,
} from '~/core/accounts/application/ports/password-hasher.port';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import {
  ADMIN_CREDENTIALS_PORT,
  type IAdminCredentialsPort,
} from '~/core/auth/application/ports/admin-credentials.port';

@Injectable()
export class AdminPasswordService {
  private bootstrapHash?: Promise<string>;

  constructor(
    @Inject(VALIDATED_CONFIG_PORT) private readonly config: IValidatedConfigPort,
    @Inject(PASSWORD_HASHER_PORT) private readonly hasher: IPasswordHasherPort,
    @Inject(ADMIN_CREDENTIALS_PORT) private readonly credentials: IAdminCredentialsPort,
  ) {}

  get login(): string {
    return this.config.get('ADMIN_LOGIN');
  }

  async verify(password: string): Promise<{ revision?: string } | null> {
    const stored = this.credentials.find(this.login);
    const hash =
      stored?.passwordHash ??
      (await (this.bootstrapHash ??= this.hasher.hash(this.config.get('ADMIN_PASSWORD'))));
    if (!(await this.hasher.verify(password, hash))) return null;

    return stored ? { revision: stored.revision } : {};
  }

  isCurrent(login: string, revision?: string): boolean {
    return login === this.login && this.credentials.find(login)?.revision === revision;
  }

  async change(currentPassword: string, newPassword: string): Promise<void> {
    const verified = await this.verify(currentPassword);
    if (!verified) throw new BadRequestException('Текущий пароль неверен');
    if (newPassword.normalize('NFKC') === currentPassword.normalize('NFKC'))
      throw new BadRequestException('Новый пароль должен отличаться от текущего');
    if (newPassword.normalize('NFKC') === this.login.normalize('NFKC'))
      throw new BadRequestException('Пароль должен отличаться от логина');

    const passwordHash = await this.hasher.hash(newPassword);
    if (
      !this.credentials.replace(this.login, verified.revision, {
        passwordHash,
        revision: randomUUID(),
      })
    )
      throw new ConflictException('Пароль уже изменился. Войдите заново');
    this.bootstrapHash = undefined;
  }
}
