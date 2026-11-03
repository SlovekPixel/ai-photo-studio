import { useRequest } from 'ahooks';
import type { UsersListType, UserType } from 'types/users';
import { deleteUser, disableUser, enableUser, getUsers } from '../_api';

const replaceUser = (list: UsersListType | undefined, user: UserType) =>
  list && { items: list.items.map((item) => (item.id === user.id ? user : item)) };

/** Список пользователей и действия над ними. После действия список правится на месте, без перезапроса. */
export const useUsers = () => {
  const { data, loading, refresh, mutate } = useRequest(getUsers, {
    // новые регистрации приходят извне — подтягиваем, когда администратор вернулся на вкладку
    refreshOnWindowFocus: true,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  const disable = async (id: string) => {
    const user = await disableUser(id);
    mutate((list) => replaceUser(list, user));
  };

  const enable = async (id: string) => {
    const user = await enableUser(id);
    mutate((list) => replaceUser(list, user));
  };

  const remove = async (id: string) => {
    await deleteUser(id);
    mutate((list) => list && { items: list.items.filter((item) => item.id !== id) });
  };

  return { users: data?.items ?? [], loading, refresh, disable, enable, remove };
};
