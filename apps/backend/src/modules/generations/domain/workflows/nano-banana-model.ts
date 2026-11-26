import { type GenerationModelVersion, getGenerationModel } from 'constants/generations';
import type { ComfyNodeType } from '~/modules/generations/domain/types/comfy.type';

export const applyNanoBananaModel = (node: ComfyNodeType, version?: GenerationModelVersion) => {
  const model = getGenerationModel('nbp-covers', version);
  if (model.nodeModel === node.inputs.model) return;

  // У нового узла настройки версии и ссылка на пакет фото находятся в DynamicCombo.
  const { aspect_ratio, images, ...inputs } = node.inputs;
  delete inputs.resolution;
  node.class_type = 'GeminiNanoBanana2V2';
  node.inputs = {
    ...inputs,
    model: model.nodeModel,
    'model.aspect_ratio': aspect_ratio,
    'model.images.image_1': images,
    'model.resolution': model.resolution,
    'model.thinking_level': 'MEDIUM',
  };
  node._meta = { title: model.title };
};
