import {
  GENERATION_WORKFLOW_MODELS,
  GENERATION_WORKFLOWS,
  type GenerationWorkflowName,
} from 'constants/generations';
import { describe, expect, it } from 'vitest';
import { nbpBranchOf } from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import {
  buildGptEditWorkflow,
  GPT_EDIT_SAVE_NODE,
} from '~/modules/generations/domain/workflows/gpt-edit.workflow';
import { buildGptPairWorkflow } from '~/modules/generations/domain/workflows/gpt-pair.workflow';
import {
  buildNbpEditWorkflow,
  NBP_EDIT_SAVE_NODE,
} from '~/modules/generations/domain/workflows/nbp-edit.workflow';
import {
  buildNbpCoversWorkflow,
  nbpCoversSaveNode,
} from '~/modules/generations/domain/workflows/nbp-covers.workflow';
import {
  buildNbpFunnelAdaptiveWorkflow,
  nbpFunnelAdaptiveSaveNode,
} from '~/modules/generations/domain/workflows/nbp-funnel-adaptive.workflow';
import {
  buildNbpFunnelWorkflow,
  nbpFunnelSaveNode,
} from '~/modules/generations/domain/workflows/nbp-funnel.workflow';
import { buildUpscaleWorkflow } from '~/modules/generations/domain/workflows/seedvr2-upscale.workflow';
import gptTemplate from '~/modules/generations/domain/workflows/templates/gpt-2imgbatch2img-cloud.json';
import nbpAdaptiveTemplate from '~/modules/generations/domain/workflows/templates/nbp-batchbatch2img-4x-cloud.json';
import nbpCoversTemplate from '~/modules/generations/domain/workflows/templates/nbp-imgbatch2img-4x-cloud.json';
import nbpFunnelTemplate from '~/modules/generations/domain/workflows/templates/nbp-imgprompts2img-4x-cloud.json';
import upscaleTemplate from '~/modules/generations/domain/workflows/templates/seedvr2-upscaler-fast-cloud.json';

const classTypes = (workflow: ComfyWorkflowType) =>
  new Set(Object.values(workflow).map(({ class_type }) => class_type));

/** Где у сценария модель: шаблон и тип её узлов. Record — новый сценарий без проверки не останется. */
const MODEL_NODES: Record<GenerationWorkflowName, [ComfyWorkflowType, string]> = {
  'nbp-covers': [nbpCoversTemplate, 'GeminiImage2Node'],
  'nbp-funnel-adaptive': [nbpAdaptiveTemplate, 'GeminiImage2Node'],
  'nbp-funnel': [nbpFunnelTemplate, 'GeminiImage2Node'],
  'gpt-covers': [gptTemplate, 'OpenAIGPTImageNodeV2'],
  'gpt-funnel-adaptive': [gptTemplate, 'OpenAIGPTImageNodeV2'],
  'seedvr2-upscale': [upscaleTemplate, 'SeedVR2LoadDiTModel'],
  'nbp-edit': [nbpFunnelTemplate, 'GeminiImage2Node'],
  'gpt-edit': [gptTemplate, 'OpenAIGPTImageNodeV2'],
};

describe('Модель на странице сценария', () => {
  // сборщики модель и качество не трогают — что в шаблоне, то и уходит в Comfy Cloud
  it.each(GENERATION_WORKFLOWS)('Должна совпадать с шаблоном сценария %s', (workflow) => {
    const [template, classType] = MODEL_NODES[workflow];
    const { nodeModel, resolution } = GENERATION_WORKFLOW_MODELS[workflow];
    const nodes = Object.values(template).filter(({ class_type }) => class_type === classType);

    expect(nodes.length).toBeGreaterThan(0);
    for (const { inputs } of nodes) {
      expect(inputs.model).toBe(nodeModel);
      expect(inputs.resolution).toBe(resolution);
    }
  });
});

// Настройки узлов сверены с Python-версией (web/api_json, web/workflows/*.py)
describe('Сборка workflow из шаблонов', () => {
  it.each([
    ['обложек', nbpCoversTemplate],
    ['адаптива воронки', nbpAdaptiveTemplate],
    ['воронки', nbpFunnelTemplate],
  ])('Шаблон NBP %s не должен читать и писать папки — в Cloud их нет', (_, template) => {
    const kinds = classTypes(template);

    expect(kinds.has('Load Image Batch')).toBe(false);
    expect(kinds.has('SaveImageKJ')).toBe(false);
    expect(kinds.has('SaveImage')).toBe(true);
  });

  it('Задача идёт по той же ветке, что и в пакете Python-версии', () => {
    expect([0, 1, 2, 3, 4, 5, 8].map(nbpBranchOf)).toEqual([0, 1, 2, 3, 0, 1, 0]);
  });

  describe('Обложки (NBP)', () => {
    const covers = (branch: number) =>
      buildNbpCoversWorkflow({
        baseImageName: 'base.png',
        photoImageName: 'photo.png',
        prompt: 'Сделай обложку',
        branch,
      });

    it('Должен оставлять одну ветку с загруженными изображениями и промптом', () => {
      const workflow = covers(1);

      expect(workflow['51']!.inputs.image).toBe('base.png');
      expect(workflow['27']!.inputs.image).toBe('photo.png');
      expect(workflow['47']!.inputs.value).toBe('Сделай обложку');
      expect(workflow['84']!.inputs).toMatchObject({
        'images.image0': ['51', 0],
        'images.image1': ['27', 0],
      });
      expect(workflow['28']!.inputs.images).toEqual(['85', 0]);
      expect(nbpCoversSaveNode(1)).toBe('28');
      for (const node of ['22', '86', '87', '24', '30', '82', '83', '31', '33', '80', '81', '34'])
        expect(workflow).not.toHaveProperty(node);
    });

    it('Должен сохранять настройки ветки: у первой aspect_ratio «auto», у остальных «3:4»', () => {
      expect(covers(0)['87']!.inputs.aspect_ratio).toBe('auto');
      expect(covers(2)['83']!.inputs.aspect_ratio).toBe('3:4');
      expect(covers(2)['83']!.inputs).toMatchObject({
        model: 'Nano Banana 2 (Gemini 3.1 Flash Image)',
        seed: 42,
        resolution: '2K',
      });
    });

    it('Должен не трогать сам шаблон', () => {
      covers(3);

      expect(nbpCoversTemplate['22'].inputs.image).toBe('example.png');
      expect(Object.keys(covers(0))).toHaveLength(Object.keys(nbpCoversTemplate).length - 12);
    });
  });

  it('Адаптив воронки (NBP): изображение папки 1 + изображение папки 2 в ветке', () => {
    const workflow = buildNbpFunnelAdaptiveWorkflow({
      firstImageName: 'model.png',
      secondImageName: 'ref.png',
      prompt: 'Адаптив',
      branch: 3,
    });

    expect(workflow['80']!.inputs.image).toBe('model.png');
    expect(workflow['33']!.inputs.image).toBe('ref.png');
    expect(workflow['47']!.inputs.value).toBe('Адаптив');
    expect(workflow['88']!.inputs).toMatchObject({
      'images.image0': ['80', 0],
      'images.image1': ['33', 0],
    });
    expect(nbpFunnelAdaptiveSaveNode(3)).toBe('34');
    for (const node of ['22', '27', '30', '24', '83']) expect(workflow).not.toHaveProperty(node);
  });

  describe('Воронка (NBP)', () => {
    it('Должен склеивать два изображения и ставить промпт в ветку', () => {
      const workflow = buildNbpFunnelWorkflow({
        firstImageName: 'one.png',
        secondImageName: 'two.png',
        prompt: 'второй',
        branch: 1,
      });

      expect(workflow['766']!.inputs.image).toBe('one.png');
      expect(workflow['768']!.inputs.image).toBe('two.png');
      expect(workflow['792']!.inputs).toMatchObject({ prompt: 'второй', images: ['782', 0] });
      expect(nbpFunnelSaveNode(1)).toBe('791');
      for (const node of ['787', '790', '796', '795', '794', '793'])
        expect(workflow).not.toHaveProperty(node);
    });

    it('Должен без второго изображения убирать склейку и брать первое напрямую', () => {
      const workflow = buildNbpFunnelWorkflow({
        firstImageName: 'one.png',
        secondImageName: null,
        prompt: 'первый',
        branch: 0,
      });

      expect(workflow).not.toHaveProperty('768');
      expect(workflow).not.toHaveProperty('782');
      expect(workflow['787']!.inputs.images).toEqual(['766', 0]);
    });
  });

  it('GPT: должен подставлять пару изображений и промпт', () => {
    const workflow = buildGptPairWorkflow({
      firstImageName: 'base.png',
      secondImageName: 'photo.png',
      prompt: 'перекрась',
    });

    expect(workflow['9']!.inputs.image).toBe('base.png');
    expect(workflow['10']!.inputs.image).toBe('photo.png');
    expect(workflow['6']!.inputs.prompt).toBe('перекрась');
    expect(gptTemplate['9'].inputs.image).not.toBe('base.png');
  });

  describe('Правка результата', () => {
    it('NBP: одно изображение напрямую, промпт и соотношение сторон исходного', () => {
      const workflow = buildNbpEditWorkflow({ imageName: 'result.png', prompt: 'убери надпись' });

      expect(workflow['766']!.inputs.image).toBe('result.png');
      expect(workflow['787']!.inputs).toMatchObject({
        prompt: 'убери надпись',
        images: ['766', 0],
        aspect_ratio: 'auto',
        resolution: '2K',
      });
      expect(NBP_EDIT_SAVE_NODE).toBe('790');
      for (const node of ['768', '782', '792', '791', '796', '795', '794', '793'])
        expect(workflow).not.toHaveProperty(node);
      // шаблон воронки не тронут
      expect(nbpFunnelTemplate['787'].inputs.aspect_ratio).toBe('3:4');
    });

    it('GPT: одно изображение без второго, размер — по исходному', () => {
      const workflow = buildGptEditWorkflow({ imageName: 'result.png', prompt: 'убери надпись' });

      expect(workflow['9']!.inputs.image).toBe('result.png');
      expect(workflow).not.toHaveProperty('10');
      expect(workflow['6']!.inputs).toMatchObject({
        prompt: 'убери надпись',
        'model.images.image_1': ['9', 0],
        'model.custom_width': ['12', 0],
      });
      expect(workflow['6']!.inputs).not.toHaveProperty('model.images.image_2');
      expect(GPT_EDIT_SAVE_NODE).toBe('11');
      expect(gptTemplate['6'].inputs).toHaveProperty('model.images.image_2');
    });
  });

  it('SeedVR2: должен подставлять изображение и минимальную ширину', () => {
    const workflow = buildUpscaleWorkflow({ imageName: 'photo.png', width: 4200 });

    expect(workflow['80']!.inputs.image).toBe('photo.png');
    expect(workflow['83']!.inputs.value).toBe(4200);
  });
});
