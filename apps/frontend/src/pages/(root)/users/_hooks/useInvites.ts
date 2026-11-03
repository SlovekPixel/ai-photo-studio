import { useRequest } from 'ahooks';
import { useState } from 'react';
import type { CreatedInviteType, CreateInviteType } from 'types/users';
import { createInvite, getInvites, revokeInvite } from '../_api';

/** Действующие ссылки-приглашения и только что созданная ссылка (её токен бэкенд отдаёт один раз). */
export const useInvites = () => {
  const [created, setCreated] = useState<CreatedInviteType | null>(null);

  const { data, loading, refresh } = useRequest(getInvites, {
    // ссылку могли использовать, пока администратор был на другой вкладке
    refreshOnWindowFocus: true,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  const create = async (payload: CreateInviteType) => {
    setCreated(await createInvite(payload));
    refresh();
  };

  const revoke = async (login: string) => {
    await revokeInvite(login);
    setCreated((current) => (current?.invite.login === login ? null : current));
    refresh();
  };

  /** Ссылка истекла: убрать её из карточки и из списка. */
  const expire = () => {
    setCreated((current) =>
      current && Date.parse(current.invite.expiresAt) <= Date.now() ? null : current,
    );
    refresh();
  };

  return {
    invites: data?.items ?? [],
    loading,
    created,
    create,
    revoke,
    expire,
    dismissCreated: () => setCreated(null),
  };
};
