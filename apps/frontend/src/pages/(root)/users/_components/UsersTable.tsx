import CheckCircleOutlined from '@ant-design/icons/es/icons/CheckCircleOutlined';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import { useRequest } from 'ahooks';
import { App, Button, Flex, Popconfirm, Table, Typography } from 'antd';
import { useState } from 'react';
import type { UserType } from 'types/users';
import { USERS_COLUMNS } from './usersColumns';

interface UsersTableProps {
  users: UserType[];
  loading: boolean;
  onRefresh: () => void;
  onDisable: (id: string) => Promise<void>;
  onEnable: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

/**
 * Таблица пользователей: выбираем строку — и блокируем, разблокируем или удаляем её.
 * Администратор — первой строкой, но не выбирается: его не заблокировать и не удалить.
 */
export const UsersTable = ({
  users,
  loading,
  onRefresh,
  onDisable,
  onEnable,
  onDelete,
}: UsersTableProps) => {
  const { message, modal } = App.useApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // выбор по id: после обновления списка выделение указывает на свежую запись
  const selected = users.find(({ id }) => id === selectedId) ?? null;

  const {
    run: runAction,
    runAsync: runActionAsync,
    loading: isActing,
  } = useRequest(
    async (action: () => Promise<void>, successText: string) => {
      await action();
      void message.success(successText);
    },
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onError: () => undefined },
  );

  // Окно ждёт ответа сервера (кнопка с крутилкой) и закрывается само — и при успехе, и при ошибке
  const confirmDisable = (user: UserType) =>
    modal.confirm({
      title: `Заблокировать ${user.login}?`,
      content: 'Все его сессии завершатся сразу. Войти он не сможет, пока вы его не разблокируете.',
      okText: 'Заблокировать',
      okButtonProps: { danger: true },
      cancelText: 'Отмена',
      onOk: () =>
        runActionAsync(
          () => onDisable(user.id),
          `${user.login} заблокирован, его сессии завершены`,
        ).catch(() => undefined),
    });

  const confirmEnable = (user: UserType) =>
    modal.confirm({
      title: `Разблокировать ${user.login}?`,
      content: 'Он снова сможет войти со своим паролем.',
      okText: 'Разблокировать',
      cancelText: 'Отмена',
      onOk: () =>
        runActionAsync(() => onEnable(user.id), `${user.login} разблокирован`).catch(
          () => undefined,
        ),
    });

  const remove = (user: UserType) =>
    runAction(async () => {
      await onDelete(user.id);
      setSelectedId(null);
    }, `${user.login} удалён`);

  return (
    <Flex vertical gap="middle">
      <Flex wrap gap="small" align="center">
        <Button
          icon={<StopOutlined />}
          disabled={!selected || Boolean(selected.disabledAt)}
          loading={isActing}
          onClick={() => selected && confirmDisable(selected)}
        >
          Заблокировать
        </Button>
        <Button
          icon={<CheckCircleOutlined />}
          disabled={!selected?.disabledAt}
          loading={isActing}
          onClick={() => selected && confirmEnable(selected)}
        >
          Разблокировать
        </Button>
        <Popconfirm
          title={`Удалить ${selected?.login}?`}
          description="Учётная запись удалится безвозвратно, сессии завершатся"
          okText="Удалить"
          okButtonProps={{ danger: true }}
          disabled={!selected}
          onConfirm={() => selected && remove(selected)}
        >
          <Button danger icon={<DeleteOutlined />} disabled={!selected} loading={isActing}>
            Удалить
          </Button>
        </Popconfirm>
        <Button
          type="text"
          icon={<ReloadOutlined />}
          aria-label="Обновить список"
          loading={loading}
          onClick={onRefresh}
        />
        {selected ? null : (
          <Typography.Text type="secondary">Выберите пользователя в таблице</Typography.Text>
        )}
      </Flex>

      <Table<UserType>
        rowKey="id"
        loading={loading}
        dataSource={users}
        columns={USERS_COLUMNS}
        // пользователей не больше девяти — страницы не нужны
        pagination={false}
        scroll={{ x: 'max-content' }}
        rowSelection={{
          type: 'radio',
          selectedRowKeys: selected ? [selected.id] : [],
          onChange: ([key]) => setSelectedId(key === undefined ? null : String(key)),
          getCheckboxProps: (user) => ({ disabled: user.isAdmin }),
        }}
        onRow={(user) => ({ onClick: user.isAdmin ? undefined : () => setSelectedId(user.id) })}
        locale={{ emptyText: 'Пока никого нет — создайте ссылку-приглашение' }}
      />
    </Flex>
  );
};
