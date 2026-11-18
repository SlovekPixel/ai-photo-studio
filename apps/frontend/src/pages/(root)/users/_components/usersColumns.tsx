import { Tag, Tooltip, Typography, type TableColumnsType } from 'antd';
import dayjs from 'dayjs';
import type { UserType } from 'types/users';
import { DATE_TIME_FORMAT } from '../_constants';

const formatDateTime = (value: string) => dayjs(value).format(DATE_TIME_FORMAT);

export const USERS_COLUMNS: TableColumnsType<UserType> = [
  {
    title: 'Ник',
    dataIndex: 'login',
    render: (login: string) => <Typography.Text strong>{login}</Typography.Text>,
  },
  { title: 'Описание', dataIndex: 'description' },
  {
    title: 'Статус',
    dataIndex: 'disabledAt',
    render: (disabledAt: string | null) =>
      disabledAt ? (
        <Tooltip title={`С ${formatDateTime(disabledAt)}`}>
          <Tag color="red">Заблокирован</Tag>
        </Tooltip>
      ) : (
        <Tag color="green">Активен</Tag>
      ),
  },
  {
    title: 'Создан',
    dataIndex: 'createdAt',
    // администратор не создаётся — он из env
    render: (createdAt: string | null) => (createdAt ? formatDateTime(createdAt) : '—'),
  },
];
