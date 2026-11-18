import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUserType } from 'types/auth';
import type { CategoryType } from 'types/gallery';
import { CurrentUser } from '~/core/auth/presentation/http/decorators/current-user.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import type { IPhotoSetCategoriesControllerPort } from '~/modules/gallery/application/port/photo-set-categories.controller.port';
import { ManageCategoriesUseCase } from '~/modules/gallery/application/use-cases/manage-categories.use-case';
import { CategoryBodyDto } from '~/modules/gallery/presentation/http/dto/category-body.dto';
import { CategoryIdParamDto } from '~/modules/gallery/presentation/http/dto/category-id-param.dto';
import { CategoryDto } from '~/modules/gallery/presentation/http/dto/category.dto';
import {
  CreateCategorySwagger,
  DeleteCategorySwagger,
  RenameCategorySwagger,
} from '~/modules/gallery/presentation/http/swagger/manage-category.swagger';

/**
 * Подкатегории галереи — общие для фото товара и контента WB. Список отдаёт GET /api/photo-sets
 * вместе с наборами; меняет их только администратор.
 */
@ApiTags('Gallery')
@Controller('photo-set-categories')
export class PhotoSetCategoriesController implements IPhotoSetCategoriesControllerPort {
  constructor(private readonly manageCategories: ManageCategoriesUseCase) {}

  @Post()
  @CreateCategorySwagger()
  @ZodResponse({ status: HttpStatus.CREATED, type: CategoryDto })
  async create(
    @Body() body: CategoryBodyDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CategoryType> {
    const category = await this.manageCategories.create(body, user);

    setLogComment(response, `Подкатегория «${category.name}» создана`);

    return category;
  }

  @Patch(':id')
  @RenameCategorySwagger()
  @ZodResponse({ status: HttpStatus.OK, type: CategoryDto })
  async rename(
    @Param() { id }: CategoryIdParamDto,
    @Body() body: CategoryBodyDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<CategoryType> {
    const { previousName, category } = await this.manageCategories.rename(id, body, user);

    setLogComment(response, `Подкатегория «${previousName}» переименована в «${category.name}»`);

    return category;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @DeleteCategorySwagger()
  async delete(
    @Param() { id }: CategoryIdParamDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const category = await this.manageCategories.delete(id, user);

    setLogComment(response, `Подкатегория «${category.name}» удалена`);
  }
}
