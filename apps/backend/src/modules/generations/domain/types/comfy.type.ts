import type { ImageMimeType } from 'constants/images';
import type { ComfyError } from '~/modules/generations/domain/errors/comfy.error';

/** Узел workflow в API-формате ComfyUI (то, что сохраняет «Export (API)»). */
export interface ComfyNodeType {
  inputs: Record<string, unknown>;
  class_type: string;
  _meta?: { title?: string };
}

/** Workflow в API-формате: ключ — ID узла. */
export type ComfyWorkflowType = Record<string, ComfyNodeType>;

/** Файл результата: так его отдаёт ComfyUI и так же принимает /view. */
export interface ComfyOutputFileType {
  filename: string;
  subfolder: string;
  type: string;
}

/** Что вернул выполненный workflow: выходы узлов по их ID и превью, если узел ничего не отдал. */
export interface ComfyPromptResultType {
  outputs: Record<string, Record<string, unknown>>;
  preview: ComfyOutputFileType | null;
}

/** Состояние отправленного workflow при опросе. */
export type ComfyPromptStateType =
  | { phase: 'queued' }
  | { phase: 'running' }
  | { phase: 'done'; result: ComfyPromptResultType }
  | { phase: 'failed'; error: ComfyError };

/** Ошибка выполнения из истории ComfyUI (`execution_error`). */
export interface ComfyExecutionErrorType {
  node_id?: string;
  node_type?: string;
  exception_type?: string;
  exception_message?: string;
}

/** Изображение для загрузки в ComfyUI. */
export interface ComfyImageUploadType {
  fileName: string;
  mimeType: ImageMimeType;
  data: Buffer;
}
