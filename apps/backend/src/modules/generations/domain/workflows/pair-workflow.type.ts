import type { GenerationModelVersion } from 'constants/generations';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';

/** Пара изображений и промпт — вход одной задачи. */
export interface ImagePairType {
  /** Имена загруженных в Comfy Cloud изображений. */
  firstImageName: string;
  secondImageName: string;
  prompt: string;
  /** Seed узла модели. */
  seed: number;
  model?: GenerationModelVersion;
}

/**
 * Шаблон «два изображения и промпт — одно изображение»: GPT Image 2, Seedream. Сценарии обложек
 * и адаптива воронки у таких моделей одинаковые — различается только шаблон.
 */
export interface PairWorkflowType {
  build: (pair: ImagePairType) => ComfyWorkflowType;
  /** Узел, файл которого скачивается как результат. */
  saveNodeId: string;
}
