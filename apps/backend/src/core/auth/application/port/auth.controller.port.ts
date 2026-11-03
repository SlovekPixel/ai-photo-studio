import type { Response } from 'express';
import type { AuthSessionType, AuthUserType, LoginType } from 'types/auth';

export interface IAuthControllerPort {
  login(body: LoginType, ip: string, response: Response): Promise<AuthSessionType>;
  refresh(refreshToken: string | undefined, response: Response): Promise<AuthSessionType>;
  logout(refreshToken: string | undefined, response: Response): Promise<void>;
  activity(): void;
  me(user: AuthUserType): AuthUserType;
}
