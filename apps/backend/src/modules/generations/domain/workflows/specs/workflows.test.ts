import {
  GENERATION_WORKFLOW_MODELS,
  GENERATION_WORKFLOWS,
  type GenerationWorkflowName,
} from 'constants/generations';
import { describe, expect, it } from 'vitest';
import { nbpBranchOf } from '~/modules/generations/domain/rules/comfy-workflow.rule';
import type { ComfyWorkflowType } from '~/modules/generations/domain/types/comfy.type';
import { buildGptPairWorkflow } from '~/modules/generations/domain/workflows/gpt-pair.workflow';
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
import {
  buildSeedreamPairWorkflow,
  SEEDREAM_SAVE_NODE,
} from '~/modules/generations/domain/workflows/seedream-pair.workflow';
import { buildUpscaleWorkflow } from '~/modules/generations/domain/workflows/seedvr2-upscale.workflow';
import gptTemplate from '~/modules/generations/domain/workflows/templates/gpt-2imgbatch2img-cloud.json';
import nbpAdaptiveTemplate from '~/modules/generations/domain/workflows/templates/nbp-batchbatch2img-4x-cloud.json';
import nbpCoversTemplate from '~/modules/generations/domain/workflows/templates/nbp-imgbatch2img-4x-cloud.json';
import nbpFunnelTemplate from '~/modules/generations/domain/workflows/templates/nbp-imgprompts2img-4x-cloud.json';
import seedreamTemplate from '~/modules/generations/domain/workflows/templates/seedream-2img2img-cloud.json';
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
  'seedream-covers': [seedreamTemplate, 'ByteDanceSeedreamNodeV3'],
  'seedream-funnel-adaptive': [seedreamTemplate, 'ByteDanceSeedreamNodeV3'],
  'seedvr2-upscale': [upscaleTemplate, 'SeedVR2LoadDiTModel'],
};

describe('Модель по умолчанию', () => {
  it.each(GENERATION_WORKFLOWS)('Должна совпадать с шаблоном сценария %s', (workflow) => {
    const [template, classType] = MODEL_NODES[workflow];
    const { nodeModel, resolution, nodeSizePreset } = GENERATION_WORKFLOW_MODELS[workflow];
    const nodes = Object.values(template).filter(({ class_type }) => class_type === classType);

    expect(nodes.length).toBeGreaterThan(0);
    for (const { inputs } of nodes) {
      expect(inputs.model).toBe(nodeModel);
      // у Seedream разрешение — пресетом размера, у остальных — полем resolution
      if (nodeSizePreset) expect(inputs['model.size_preset']).toBe(nodeSizePreset);
      else expect(inputs.resolution).toBe(resolution);
    }
  });
});

describe('Версии моделей', () => {
  const pair = {
    firstImageName: 'first.png',
    secondImageName: 'second.png',
    prompt: 'Промпт',
    seed: 2,
  };

  it('Должен передавать пакет фотографий в узел Gemini Nano Banana 2.1', () => {
    const nodes = buildNbpCoversWorkflow({
      baseImageName: pair.firstImageName,
      photoImageName: pair.secondImageName,
      branch: 0,
      prompt: pair.prompt,
      seed: pair.seed,
      model: 'Gemini Nano Banana 2.1',
    });
    expect(nodes['87']).toMatchObject({
      class_type: 'GeminiNanoBanana2V2',
      inputs: {
        model: 'Gemini Nano Banana 2.1',
        'model.aspect_ratio': 'auto',
        'model.images.image_1': ['86', 0],
        'model.resolution': '2K',
      },
    });
    expect(nodes['87']!.inputs).not.toHaveProperty('images');
  });

  it('Должен отправлять в GPT Image 1.5 только поддерживаемые настройки размера', () => {
    const nodes = buildGptPairWorkflow({ ...pair, model: 'gpt-image-1.5' });
    expect(nodes['6']).toMatchObject({
      class_type: 'OpenAIGPTImageNodeV2',
      inputs: { model: 'gpt-image-1.5', 'model.size': 'auto' },
    });
    expect(nodes['6']!.inputs).not.toHaveProperty(['model.custom_width']);
    expect(nodes).not.toHaveProperty('12');
  });

  it.each([
    ['seedream 5.0 pro', '(2K) 1728x2304 (3:4)'],
    ['seedream 5.0 flash', '(2K) 1776x2368 (3:4)'],
    ['seedream 5.0 lite', '(2K) 1728x2304 (3:4)'],
  ] as const)('Должен для %s выбирать поддерживаемый пресет 3:4', (model, preset) => {
    const { inputs } = buildSeedreamPairWorkflow({ ...pair, model })['1']!;
    expect(inputs).toMatchObject({ model, 'model.size_preset': preset });
    expect(inputs).not.toHaveProperty(['model.background']);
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
        seed: 1234,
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
        resolution: '2K',
      });
    });

    it('Должен ставить seed задачи в узел Gemini её ветки', () => {
      expect(covers(2)['83']!.inputs.seed).toBe(1234);
      expect(covers(0)['87']!.inputs.seed).toBe(1234);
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
      seed: 77,
    });

    expect(workflow['80']!.inputs.image).toBe('model.png');
    expect(workflow['33']!.inputs.image).toBe('ref.png');
    expect(workflow['47']!.inputs.value).toBe('Адаптив');
    expect(workflow['88']!.inputs).toMatchObject({
      'images.image0': ['80', 0],
      'images.image1': ['33', 0],
    });
    expect(workflow['89']!.inputs.seed).toBe(77);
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
        seed: 5000,
      });

      expect(workflow['766']!.inputs.image).toBe('one.png');
      expect(workflow['768']!.inputs.image).toBe('two.png');
      expect(workflow['792']!.inputs).toMatchObject({
        prompt: 'второй',
        images: ['782', 0],
        seed: 5000,
      });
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
        seed: 1,
      });

      expect(workflow).not.toHaveProperty('768');
      expect(workflow).not.toHaveProperty('782');
      expect(workflow['787']!.inputs.images).toEqual(['766', 0]);
    });
  });

  it('GPT: должен подставлять пару изображений, промпт и seed', () => {
    const workflow = buildGptPairWorkflow({
      firstImageName: 'base.png',
      secondImageName: 'photo.png',
      prompt: 'перекрась',
      seed: 9999,
    });

    expect(workflow['9']!.inputs.image).toBe('base.png');
    expect(workflow['10']!.inputs.image).toBe('photo.png');
    expect(workflow['6']!.inputs).toMatchObject({ prompt: 'перекрась', seed: 9999 });
    expect(gptTemplate['9'].inputs.image).not.toBe('base.png');
  });

  describe('Seedream', () => {
    const workflow = () =>
      buildSeedreamPairWorkflow({
        firstImageName: 'base.png',
        secondImageName: 'photo.png',
        prompt: 'сделай обложку',
        seed: 321,
      });

    it('Должен подставлять пару изображений и промпт', () => {
      const built = workflow();

      expect(built['5']!.inputs.image).toBe('base.png');
      expect(built['6']!.inputs.image).toBe('photo.png');
      expect(built['1']!.inputs).toMatchObject({
        prompt: 'сделай обложку',
        'model.images.image_1': ['5', 0],
        'model.images.image_2': ['6', 0],
      });
      expect(built[SEEDREAM_SAVE_NODE]!.inputs.images).toEqual(['1', 0]);
      expect(seedreamTemplate['5'].inputs.image).not.toBe('base.png');
    });

    it('Должен менять только промпт, изображения и seed — остальное как в шаблоне', () => {
      const settings = workflow()['1']!.inputs;

      expect(settings).toEqual({
        ...seedreamTemplate['1'].inputs,
        prompt: 'сделай обложку',
        'model.seed': 321,
      });
      expect(settings).toMatchObject({
        'model.size_preset': '(2K) 1776x2368 (3:4)',
        'model.watermark': false,
      });
      expect(workflow()['4']).toEqual(seedreamTemplate['4']);
    });
  });

  it('SeedVR2: должен подставлять изображение и минимальную ширину', () => {
    const workflow = buildUpscaleWorkflow({ imageName: 'photo.png', width: 4200 });

    expect(workflow['80']!.inputs.image).toBe('photo.png');
    expect(workflow['83']!.inputs.value).toBe(4200);
  });
});
