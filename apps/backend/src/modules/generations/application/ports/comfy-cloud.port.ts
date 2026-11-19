import type { ComfyServiceStatusType } from 'types/generations';
import type {
  ComfyImageUploadType,
  ComfyOutputFileType,
  ComfyPromptStateType,
  ComfyWorkflowType,
} from '~/modules/generations/domain/types/comfy.type';

export const COMFY_CLOUD_PORT = Symbol('IComfyCloudPort');

/**
 * Comfy Cloud: все сценарии выполняются там. Сбои — только ComfyError с понятным текстом:
 * по его коду видно, что кончились кредиты, ключ неверный или Cloud не отвечает.
 * signal прерывает запрос при остановке сервера.
 */
export interface IComfyCloudPort {
  /** Загружает изображение во входную папку Cloud; возвращает имя для узла LoadImage. */
  uploadImage(image: ComfyImageUploadType, signal?: AbortSignal): Promise<string>;
  /** Ставит workflow в очередь; возвращает prompt_id. */
  submit(workflow: ComfyWorkflowType, signal?: AbortSignal): Promise<string>;
  getState(promptId: string, signal?: AbortSignal): Promise<ComfyPromptStateType>;
  download(file: ComfyOutputFileType, signal?: AbortSignal): Promise<Buffer>;
  /** Отвечает ли Cloud и принят ли ключ из «Настроек» — для экрана генерации, без траты кредитов. */
  checkConnection(): Promise<ComfyServiceStatusType>;
  /** Принимает ли Cloud этот ключ — перед сохранением в «Настройках». Нет — ComfyError с причиной. */
  verifyKey(apiKey: string): Promise<void>;
}
