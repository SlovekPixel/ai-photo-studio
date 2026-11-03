import { UseGuards } from '@nestjs/common';
import { IsAdminGuard } from '~/core/auth/presentation/http/guards/is-admin.guard';

/** Эндпоинт (или весь контроллер) только для администратора. */
export const IsAdmin = () => UseGuards(IsAdminGuard);
