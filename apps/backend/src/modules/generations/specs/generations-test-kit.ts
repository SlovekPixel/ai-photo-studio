import type { AuthUserType } from 'types/auth';
import type { GenerationWorkflowType } from 'types/generations';
import { mock } from 'vitest-mock-extended';
import type { CheckUserActiveUseCase } from '~/core/auth/application/use-cases/check-user-active.use-case';
import type { ConfigSchemaType } from '~/core/config/domain/schemas/config.schema';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';
import { InMemoryIntegrationSecrets } from '~/core/secrets/specs/in-memory-integration-secrets';
import { InMemoryFileStorage } from '~/core/storage/specs/in-memory-file-storage';
import type { AttachRunInputsUseCase } from '~/modules/gallery/application/use-cases/attach-run-inputs.use-case';
import type { CreateResultRunUseCase } from '~/modules/gallery/application/use-cases/create-result-run.use-case';
import type { DeleteResultRunUseCase } from '~/modules/gallery/application/use-cases/delete-result-run.use-case';
import type { DiscardEmptyResultRunUseCase } from '~/modules/gallery/application/use-cases/discard-empty-result-run.use-case';
import type { GetGalleryPhotoUseCase } from '~/modules/gallery/application/use-cases/get-gallery-photo.use-case';
import type { GetPhotoSetSourcesUseCase } from '~/modules/gallery/application/use-cases/get-photo-set-sources.use-case';
import type { GetResultRunFileNamesUseCase } from '~/modules/gallery/application/use-cases/get-result-run-file-names.use-case';
import type { SaveResultFileUseCase } from '~/modules/gallery/application/use-cases/save-result-file.use-case';
import type { PhotoSetSourcesType } from '~/modules/gallery/domain/types/result-run.type';
import type { IComfyCloudPort } from '~/modules/generations/application/ports/comfy-cloud.port';
import { NbpCoversScenario } from '~/modules/generations/application/scenarios/nbp-covers.scenario';
import { NbpFunnelAdaptiveScenario } from '~/modules/generations/application/scenarios/nbp-funnel-adaptive.scenario';
import { NbpFunnelScenario } from '~/modules/generations/application/scenarios/nbp-funnel.scenario';
import {
  GptCoversScenario,
  SeedreamCoversScenario,
} from '~/modules/generations/application/scenarios/pair-covers.scenario';
import {
  GptFunnelAdaptiveScenario,
  SeedreamFunnelAdaptiveScenario,
} from '~/modules/generations/application/scenarios/pair-funnel-adaptive.scenario';
import { TaskRerunScenario } from '~/modules/generations/application/scenarios/task-rerun.scenario';
import { UpscaleScenario } from '~/modules/generations/application/scenarios/upscale.scenario';
import { CloudTaskService } from '~/modules/generations/application/services/cloud-task.service';
import { GenerationInputsService } from '~/modules/generations/application/services/generation-inputs.service';
import { GenerationRunnerService } from '~/modules/generations/application/services/generation-runner.service';
import { GenerationScenariosService } from '~/modules/generations/application/services/generation-scenarios.service';
import { StartGenerationUseCase } from '~/modules/generations/application/use-cases/start-generation.use-case';
import type { ComfyPromptResultType } from '~/modules/generations/domain/types/comfy.type';
import type {
  GenerationRequestsType,
  UploadedImageType,
} from '~/modules/generations/domain/types/generation-input.type';
import type { GenerationJobRecordType } from '~/modules/generations/domain/types/generation-job.type';
import { SqliteGenerationJobsStoreAdapter } from '~/modules/generations/infrastructure/adapters/sqlite-generation-jobs-store.adapter';
import { InMemoryGenerationQueueAdapter } from '~/modules/generations/specs/in-memory-generation-queue';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

export const ADMIN: AuthUserType = { id: 'admin', login: 'admin', isAdmin: true };
export const MARIA: AuthUserType = { id: 'maria-id', login: 'maria', isAdmin: false };
export const IVAN: AuthUserType = { id: 'ivan-id', login: 'ivan', isAdmin: false };

export const PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('png'),
]);

export const uploadedPng = (): UploadedImageType => ({
  originalName: 'base.png',
  mimeType: 'image/png',
  data: PNG_BYTES,
});

/** ID наборов в тестах: валидные UUID, по которым видно, что это за набор. */
export const SET_IDS = {
  photos: '0b9d6a3e-6f3c-4a59-9a8f-000000000001',
  models: '0b9d6a3e-6f3c-4a59-9a8f-000000000002',
  refs: '0b9d6a3e-6f3c-4a59-9a8f-000000000003',
  empty: '0b9d6a3e-6f3c-4a59-9a8f-000000000004',
} as const;

/** Результат Cloud-задачи: один файл в узле сохранения. */
export const cloudResult = (saveNodeId: string): ComfyPromptResultType => ({
  outputs: { [saveNodeId]: { images: [{ filename: 'out.png', subfolder: '', type: 'output' }] } },
  preview: null,
});

/** Узлы сохранения всех шаблонов: GPT, Seedream, SeedVR2, ветки NBP. */
const SAVE_NODES = ['11', '4', '91', '24', '28', '31', '34', '790', '791', '793', '795'];

/** Выполненная Cloud-задача: у любого узла сохранения есть файл. */
export const CLOUD_DONE = {
  phase: 'done',
  result: {
    outputs: Object.fromEntries(SAVE_NODES.map((node) => [node, cloudResult(node).outputs[node]!])),
    preview: null,
  },
} as const;

export interface SavedResultType {
  /** ID результата в описи галереи — его генерация запоминает у задачи. */
  id: string;
  runId: string;
  name: string;
  data: Buffer;
}

/** ID фото набора в тестах: по нему видно, что это за фото. */
export const photoIdOf = (setName: string, photoName: string) => `${setName}/${photoName}`;

/**
 * Application-слой генераций целиком: настоящие сценарии, раннер, SQLite-хранилище генераций
 * и очередь в памяти; ComfyUI и галерея — моки, файлы — хранилище в памяти. По умолчанию всё успешно.
 */
export const createGenerationsKit = async (overrides: Partial<ConfigSchemaType> = {}) => {
  const config = createConfigStub({
    COMFYUI_API_KEY: 'test-key',
    COMFYUI_POLL_INTERVAL: 0,
    ...overrides,
  });
  // ключ Comfy задаётся в «Настройках»; COMFYUI_API_KEY: '' — ключа нет
  const secrets = new InMemoryIntegrationSecrets({ comfyui: config.get('COMFYUI_API_KEY') });
  const database = new SqliteDatabase(createConfigStub({ DATABASE_PATH: ':memory:' }));
  const store = new SqliteGenerationJobsStoreAdapter(database);
  const queue = new InMemoryGenerationQueueAdapter();
  const storage = new InMemoryFileStorage();
  const cloud = mock<IComfyCloudPort>();
  const photoSetSources = mock<GetPhotoSetSourcesUseCase>();
  const galleryPhoto = mock<GetGalleryPhotoUseCase>();
  const runFileNames = mock<GetResultRunFileNamesUseCase>();
  const createResultRun = mock<CreateResultRunUseCase>();
  const attachRunInputs = mock<AttachRunInputsUseCase>();
  const saveResultFile = mock<SaveResultFileUseCase>();
  const discardEmptyResultRun = mock<DiscardEmptyResultRunUseCase>();
  const deleteResultRun = mock<DeleteResultRunUseCase>();
  const checkUserActive = mock<CheckUserActiveUseCase>();
  checkUserActive.execute.mockResolvedValue(true);

  const inputs = new GenerationInputsService(photoSetSources, galleryPhoto);
  const cloudTasks = new CloudTaskService(config, cloud, storage);
  const scenarios = new GenerationScenariosService(
    new NbpCoversScenario(inputs, cloudTasks),
    new NbpFunnelAdaptiveScenario(inputs, cloudTasks),
    new NbpFunnelScenario(inputs, cloudTasks),
    new GptCoversScenario(inputs, cloudTasks),
    new GptFunnelAdaptiveScenario(inputs, cloudTasks),
    new SeedreamCoversScenario(inputs, cloudTasks),
    new SeedreamFunnelAdaptiveScenario(inputs, cloudTasks),
    new UpscaleScenario(inputs, cloudTasks),
    new TaskRerunScenario(store, inputs, cloudTasks, runFileNames),
  );
  const runner = new GenerationRunnerService(
    store,
    queue,
    storage,
    scenarios,
    createResultRun,
    attachRunInputs,
    saveResultFile,
    discardEmptyResultRun,
    deleteResultRun,
  );
  const startGeneration = new StartGenerationUseCase(
    secrets,
    store,
    queue,
    storage,
    inputs,
    scenarios,
    checkUserActive,
  );

  /** Наборы галереи: фото лежат в хранилище под upload/<набор>/<имя>. */
  const sets = new Map<string, PhotoSetSourcesType>();
  const addSet = (id: string, name: string, ...photoNames: string[]) => {
    const photos = photoNames.map((photoName) => ({
      id: photoIdOf(name, photoName),
      name: photoName,
      storageKey: `upload/${name}/${photoName}`,
      mimeType: 'image/png' as const,
    }));
    for (const { storageKey } of photos) void storage.put(storageKey, PNG_BYTES, 'image/png');
    sets.set(id, {
      id,
      name,
      photos,
      section: 'product',
      sourceFolder: `Исходные фото товара/Поло/${name}`,
    });
  };
  photoSetSources.execute.mockImplementation(async (id) => sets.get(id) ?? null);
  photoSetSources.findSet.mockImplementation(async (id) => sets.get(id) ?? null);
  photoSetSources.findPickedPhotos.mockImplementation(async (photoIds) => {
    const picked = new Set(photoIds);
    return [...sets.values()].flatMap(({ id, name, photos, section, sourceFolder }) =>
      photos
        .filter((photo) => picked.has(photo.id))
        .map((photo) => ({
          ...photo,
          setId: id,
          setName: name,
          section,
          sourceFolder,
        })),
    );
  });
  const markAsWbSet = (id: string) => {
    const set = sets.get(id)!;
    set.section = 'wb';
    set.sourceFolder = `Исходный контент для WB/Поло/Воронки/${set.name}`;
  };
  // фото галереи по ID — для изображений формы, взятых из галереи
  galleryPhoto.execute.mockImplementation(async (photoId) => {
    for (const set of sets.values()) {
      const photo = set.photos.find(({ id }) => id === photoId);
      if (photo) return { ...photo, size: PNG_BYTES.length };
    }

    return null;
  });

  /** Папки генераций в галерее: ID генерации → набор и имя папки. */
  const runs = new Map<string, { setId: string; folder: string }>();
  const saved: SavedResultType[] = [];
  // папка уже есть — та же: в неё пишет перезапуск задачи, как и в галерее
  createResultRun.execute.mockImplementation(async ({ runId, setId, workflow }) => {
    const folder = runs.get(runId)?.folder ?? `${workflow}_run`;
    runs.set(runId, { setId, folder });

    return folder;
  });
  saveResultFile.execute.mockImplementation(async (runId, name, data) => {
    const id = `result-${saved.length + 1}`;
    saved.push({ id, runId, name, data });

    return id;
  });
  // занятые имена папки — из сохранённых результатов, как опись галереи
  runFileNames.execute.mockImplementation(async (runId) =>
    saved.filter((result) => result.runId === runId).map(({ name }) => name),
  );

  let promptNumber = 0;
  cloud.uploadImage.mockImplementation(async ({ fileName }) => `cloud-${fileName}`);
  cloud.submit.mockImplementation(async () => `cloud-${++promptNumber}`);
  cloud.getState.mockResolvedValue(CLOUD_DONE);
  cloud.download.mockResolvedValue(PNG_BYTES);

  await runner.onModuleInit();

  /** Ставит генерацию в очередь и ждёт, пока очередь опустеет. */
  const run = async <W extends GenerationWorkflowType>(
    owner: AuthUserType,
    workflow: W,
    request: GenerationRequestsType[W],
  ): Promise<GenerationJobRecordType> => {
    const job = await startGeneration.execute(owner, workflow, request);
    await queue.idle();

    return (await store.findById(job.id))!;
  };

  return {
    config,
    database,
    store,
    queue,
    storage,
    cloud,
    photoSetSources,
    galleryPhoto,
    runFileNames,
    runs,
    createResultRun,
    attachRunInputs,
    saveResultFile,
    discardEmptyResultRun,
    deleteResultRun,
    checkUserActive,
    runner,
    startGeneration,
    sets,
    addSet,
    markAsWbSet,
    saved,
    run,
  };
};

export type GenerationsKitType = Awaited<ReturnType<typeof createGenerationsKit>>;

export const itemStatuses = (job: Pick<GenerationJobRecordType, 'items'>) =>
  job.items.map(({ status }) => status);

/** Висящий ответ Cloud: задача «в работе», пока тест её не отпустит. */
export const holdCloud = (kit: GenerationsKitType) => {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  kit.cloud.getState.mockImplementation(async () => {
    await held;

    return CLOUD_DONE;
  });

  return () => release();
};
