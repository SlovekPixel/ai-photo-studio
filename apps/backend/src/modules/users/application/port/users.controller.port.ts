import type { Response } from 'express';
import type { UsersListType, UserType } from 'types/users';
import type { UserIdParamType } from '~/modules/users/domain/types/user-id-param.type';

export interface IUsersControllerPort {
  getUsers(): Promise<UsersListType>;
  disable(params: UserIdParamType, response: Response): Promise<UserType>;
  enable(params: UserIdParamType, response: Response): Promise<UserType>;
  delete(params: UserIdParamType, response: Response): Promise<void>;
}
