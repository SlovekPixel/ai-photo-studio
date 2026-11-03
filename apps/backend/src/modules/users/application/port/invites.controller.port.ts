import type { Response } from 'express';
import type { CreatedInviteType, CreateInviteType, InvitesListType } from 'types/users';
import type { InviteLoginParamType } from '~/modules/users/domain/types/invite-login-param.type';

export interface IInvitesControllerPort {
  getInvites(): Promise<InvitesListType>;
  create(body: CreateInviteType, response: Response): Promise<CreatedInviteType>;
  revoke(params: InviteLoginParamType, response: Response): Promise<void>;
}
