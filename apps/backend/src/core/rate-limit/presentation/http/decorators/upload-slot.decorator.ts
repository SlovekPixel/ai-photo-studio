import { UseGuards } from '@nestjs/common';
import { UploadSlotGuard } from '~/core/rate-limit/presentation/http/guards/upload-slot.guard';

/**
 * Эндпоинт принимает файлы в память: у пользователя одновременно — не больше UPLOADS_PER_USER_LIMIT таких запросов.
 * Модуль контроллера импортирует RateLimitModule — счётчик у всех эндпоинтов один.
 */
export const UploadSlot = () => UseGuards(UploadSlotGuard);
