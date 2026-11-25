import type { z } from 'zod';
import type {
  deleteLogoFilesSchema,
  logoArchiveTicketRequestSchema,
  logoPhotosResultSchema,
  logoRunDetailsSchema,
  logoRunKindSchema,
  logoRunSchema,
  logoRunsListSchema,
  logoStorageResultSchema,
} from './schemas';

export type LogoRunType = z.infer<typeof logoRunSchema>;
export type LogoRunKindType = z.infer<typeof logoRunKindSchema>;
export type LogoRunsListType = z.infer<typeof logoRunsListSchema>;
export type LogoRunDetailsType = z.infer<typeof logoRunDetailsSchema>;
export type LogoPhotosResultType = z.infer<typeof logoPhotosResultSchema>;
export type DeleteLogoFilesType = z.infer<typeof deleteLogoFilesSchema>;
export type LogoArchiveTicketRequestType = z.infer<typeof logoArchiveTicketRequestSchema>;
export type LogoStorageResultType = z.infer<typeof logoStorageResultSchema>;
