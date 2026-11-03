import type { Response } from 'express';
import type {
  InvitePreviewType,
  InviteTokenType,
  RegistrationResultType,
  RegistrationType,
} from 'types/users';

export interface IRegistrationControllerPort {
  check(body: InviteTokenType): Promise<InvitePreviewType>;
  register(body: RegistrationType, response: Response): Promise<RegistrationResultType>;
}
