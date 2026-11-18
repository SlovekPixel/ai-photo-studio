import type { Response } from 'express';
import type { AuthUserType } from 'types/auth';
import type { CategoryBodyType, CategoryType } from 'types/gallery';
import type { CategoryIdParamType } from '~/modules/gallery/domain/types/category-id-param.type';

export interface IPhotoSetCategoriesControllerPort {
  create(body: CategoryBodyType, user: AuthUserType, response: Response): Promise<CategoryType>;
  rename(
    params: CategoryIdParamType,
    body: CategoryBodyType,
    user: AuthUserType,
    response: Response,
  ): Promise<CategoryType>;
  delete(params: CategoryIdParamType, user: AuthUserType, response: Response): Promise<void>;
}
