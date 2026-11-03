import type { StorageUsageType } from 'types/gallery';
import { api } from '~/apiInstance';

/** Сбой этого запроса отдельного уведомления не стоит: шкала просто подождёт следующей сверки. */
export const getStorageUsage = async () =>
  api.get('photo-sets/usage', { context: { skipErrorToast: true } }).json<StorageUsageType>();
