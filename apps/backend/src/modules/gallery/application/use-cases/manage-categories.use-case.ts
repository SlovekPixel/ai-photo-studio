import {
  ForbiddenException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { CategoryBodyType, CategoryType } from 'types/gallery';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import { createCategoryNameTakenError } from '~/modules/gallery/application/errors/gallery-errors';
import { toCategory } from '~/modules/gallery/application/mappers/photo-sets.mapper';
import {
  CATEGORIES_REPOSITORY_PORT,
  type ICategoriesRepositoryPort,
} from '~/modules/gallery/application/ports/categories-repository.port';
import { canManageGallery } from '~/modules/gallery/domain/rules/photo-set-access.rule';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/**
 * Подкатегории галереи — поло, джинсы, водолазки и свои: общие для фото товара и контента WB.
 * Заводит, переименовывает и удаляет их только администратор; удалить можно только пустую.
 * Переименование папки наборов в хранилище не меняет — новые наборы лягут уже под новым названием.
 */
@Injectable()
export class ManageCategoriesUseCase {
  private readonly logger = new Logger('Gallery');

  constructor(
    @Inject(CATEGORIES_REPOSITORY_PORT)
    private readonly categories: ICategoriesRepositoryPort,
  ) {}

  async create({ name }: CategoryBodyType, user: AuthUserType): Promise<CategoryType> {
    this.checkManager(user);

    const category = await this.categories.create(name);
    if (category === 'name-taken') throw createCategoryNameTakenError();

    this.logger.log(`Подкатегория «${name}» создана пользователем ${user.login}`);

    return toCategory(category);
  }

  /** Прежнее название — для журнала. */
  async rename(
    id: string,
    { name }: CategoryBodyType,
    user: AuthUserType,
  ): Promise<{ previousName: string; category: CategoryType }> {
    this.checkManager(user);

    const previous = await this.categories.findById(id);
    if (!previous) throw new NotFoundException(GALLERY_MESSAGES.categoryNotFound);

    const category = await this.categories.rename(id, name);
    if (category === 'not-found') throw new NotFoundException(GALLERY_MESSAGES.categoryNotFound);
    if (category === 'name-taken') throw createCategoryNameTakenError();

    return { previousName: previous.name, category: toCategory(category) };
  }

  /** Удалённая подкатегория — для журнала. */
  async delete(id: string, user: AuthUserType): Promise<CategoryType> {
    this.checkManager(user);

    const category = await this.categories.findById(id);
    if (!category) throw new NotFoundException(GALLERY_MESSAGES.categoryNotFound);

    const result = await this.categories.delete(id);
    if (result === 'not-found') throw new NotFoundException(GALLERY_MESSAGES.categoryNotFound);
    if (result === 'not-empty')
      throw new ErrorWithDetails({
        status: HttpStatus.CONFLICT,
        message: GALLERY_MESSAGES.categoryNotEmpty,
        details: GALLERY_MESSAGES.categoryNotEmptyDetails,
      });

    this.logger.log(`Подкатегория «${category.name}» удалена пользователем ${user.login}`);

    return toCategory(category);
  }

  private checkManager(user: AuthUserType): void {
    if (!canManageGallery(user)) throw new ForbiddenException(GALLERY_MESSAGES.notManager);
  }
}
