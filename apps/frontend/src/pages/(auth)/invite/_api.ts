import type { InvitePreviewType, RegistrationResultType, RegistrationType } from 'types/users';
import { api, type ApiContext } from '~/apiInstance';

// у гостя нет access-токена — обновлять на 401 нечего
const publicContext: ApiContext = { skipAuthRefresh: true };

// токен — секрет, поэтому в теле, а не в URL: URL бэкенд пишет в журнал
export const checkInvite = async (token: string) =>
  api
    .post('registration/check', {
      json: { token },
      // недействительную ссылку страница показывает сама, без toast
      context: { ...publicContext, skipErrorToast: true },
    })
    .json<InvitePreviewType>();

export const register = async (payload: RegistrationType) =>
  api
    .post('registration', { json: payload, context: publicContext })
    .json<RegistrationResultType>();
