import { createZodDto } from 'nestjs-zod';
import { resultRunArchiveTicketSchema } from 'types/gallery/schemas';
import {
  deleteLogoFilesSchema,
  logoArchiveTicketRequestSchema,
  logoPhotosResultSchema,
  logoRunDetailsSchema,
  logoRunSchema,
  logoRunsListSchema,
  logoStorageResultSchema,
  svgPlacementQuerySchema,
} from 'types/logo-overlay/schemas';
import {
  logoFileParamSchema,
  logoRunParamSchema,
} from '~/modules/logo-overlay/domain/types/logo-params.type';
import { resultRunArchiveQuerySchema } from '~/modules/gallery/domain/types/photo-set-params.type';

export class LogoRunParamDto extends createZodDto(logoRunParamSchema) {}
export class LogoFileParamDto extends createZodDto(logoFileParamSchema) {}
export class LogoRunDto extends createZodDto(logoRunSchema) {}
export class SvgPlacementQueryDto extends createZodDto(svgPlacementQuerySchema) {}
export class LogoRunsListDto extends createZodDto(logoRunsListSchema) {}
export class LogoRunDetailsDto extends createZodDto(logoRunDetailsSchema) {}
export class LogoPhotosResultDto extends createZodDto(logoPhotosResultSchema) {}
export class DeleteLogoFilesDto extends createZodDto(deleteLogoFilesSchema) {}
export class LogoStorageResultDto extends createZodDto(logoStorageResultSchema) {}
export class LogoArchiveTicketRequestDto extends createZodDto(logoArchiveTicketRequestSchema) {}
export class LogoArchiveTicketDto extends createZodDto(resultRunArchiveTicketSchema) {}
export class LogoArchiveQueryDto extends createZodDto(resultRunArchiveQuerySchema) {}
