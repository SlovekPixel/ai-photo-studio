import type { z } from 'zod';
import type {
  comfyServiceStatusSchema,
  coversGenerationSchema,
  editGenerationSchema,
  funnelAdaptiveGenerationSchema,
  funnelGenerationSchema,
  generationCountsSchema,
  generationErrorSchema,
  generationInputFieldSchema,
  generationInputSchema,
  generationItemResultSchema,
  generationItemSchema,
  generationItemStatusSchema,
  generationJobEventSchema,
  generationJobSchema,
  generationJobsPageSchema,
  generationJobsQuerySchema,
  generationJobStatusSchema,
  generationJobSummarySchema,
  generationResultsSchema,
  generationSourceSchema,
  generationsStatusSchema,
  generationWorkflowSchema,
  upscaleGenerationSchema,
} from './schemas';

export type GenerationWorkflowType = z.infer<typeof generationWorkflowSchema>;
export type CoversGenerationType = z.infer<typeof coversGenerationSchema>;
export type FunnelAdaptiveGenerationType = z.infer<typeof funnelAdaptiveGenerationSchema>;
export type FunnelGenerationType = z.infer<typeof funnelGenerationSchema>;
export type UpscaleGenerationType = z.infer<typeof upscaleGenerationSchema>;
export type EditGenerationType = z.infer<typeof editGenerationSchema>;
export type GenerationItemStatusType = z.infer<typeof generationItemStatusSchema>;
export type GenerationJobStatusType = z.infer<typeof generationJobStatusSchema>;
export type GenerationErrorType = z.infer<typeof generationErrorSchema>;
export type GenerationInputFieldType = z.infer<typeof generationInputFieldSchema>;
export type GenerationInputType = z.infer<typeof generationInputSchema>;
export type GenerationSourceType = z.infer<typeof generationSourceSchema>;
export type GenerationItemResultType = z.infer<typeof generationItemResultSchema>;
export type GenerationItemType = z.infer<typeof generationItemSchema>;
export type GenerationCountsType = z.infer<typeof generationCountsSchema>;
export type GenerationResultsType = z.infer<typeof generationResultsSchema>;
export type GenerationJobSummaryType = z.infer<typeof generationJobSummarySchema>;
export type GenerationJobType = z.infer<typeof generationJobSchema>;
export type GenerationJobsQueryType = z.infer<typeof generationJobsQuerySchema>;
export type GenerationJobsPageType = z.infer<typeof generationJobsPageSchema>;
export type GenerationJobEventType = z.infer<typeof generationJobEventSchema>;
export type ComfyServiceStatusType = z.infer<typeof comfyServiceStatusSchema>;
export type GenerationsStatusType = z.infer<typeof generationsStatusSchema>;
