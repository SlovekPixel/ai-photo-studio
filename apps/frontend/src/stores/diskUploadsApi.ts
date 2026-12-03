import type {
  DiskUploadPreviewType,
  DiskUploadsListType,
  DiskUploadType,
  StartDiskUploadType,
  YandexDiskStatusType,
} from 'types/yandex-disk';
import { api } from '~/apiInstance';

/** Подключён ли Яндекс Диск. Без уведомления: кнопка выгрузки просто останется неактивной. */
export const getYandexDiskStatus = async () =>
  api.get('yandex-disk/status', { context: { skipErrorToast: true } }).json<YandexDiskStatusType>();

export const startDiskUpload = async (payload: StartDiskUploadType) =>
  api.post('yandex-disk/uploads', { json: payload }).json<DiskUploadType>();

/** Свои выгрузки за сутки. Опрос в фоне: сбой отдельного уведомления не стоит — следующий опрос догонит. */
export const getDiskUploads = async () =>
  api.get('yandex-disk/uploads', { context: { skipErrorToast: true } }).json<DiskUploadsListType>();

export const previewDiskUpload = (payload: StartDiskUploadType) =>
  api.post('yandex-disk/uploads/preview', { json: payload }).json<DiskUploadPreviewType>();
