import { Tag, Typography, type TableColumnsType } from 'antd';
import dayjs from 'dayjs';
import type { SortOrderType } from 'types/common';
import type { LogEntryType } from 'types/logs';
import { DATE_TIME_FORMAT, getStatusColor, LEVEL_COLORS } from '../_constants';

// третий 'descend' не даёт сбросить сортировку в «никакую» — по времени сортировка есть всегда
const TIME_SORT_DIRECTIONS: ('ascend' | 'descend')[] = ['descend', 'ascend', 'descend'];

export const createLogsColumns = (sort: SortOrderType): TableColumnsType<LogEntryType> => [
  {
    title: 'Время',
    dataIndex: 'timestamp',
    key: 'timestamp',
    width: 170,
    sorter: true,
    sortOrder: sort === 'asc' ? 'ascend' : 'descend',
    sortDirections: TIME_SORT_DIRECTIONS,
    render: (timestamp: string) => dayjs(timestamp).format(DATE_TIME_FORMAT),
  },
  {
    title: 'Уровень',
    dataIndex: 'level',
    key: 'level',
    width: 100,
    render: (level: LogEntryType['level']) => <Tag color={LEVEL_COLORS[level]}>{level}</Tag>,
  },
  {
    title: 'Источник',
    dataIndex: 'context',
    key: 'context',
    width: 110,
  },
  {
    title: 'Запрос / событие',
    key: 'request',
    render: (_, { method, path, message }) =>
      path ? (
        <>
          <Typography.Text strong>{method}</Typography.Text> {path}
        </>
      ) : (
        message
      ),
  },
  {
    title: 'Статус',
    dataIndex: 'statusCode',
    key: 'statusCode',
    width: 90,
    render: (statusCode?: number) =>
      statusCode === undefined ? null : <Tag color={getStatusColor(statusCode)}>{statusCode}</Tag>,
  },
  {
    title: 'Комментарий',
    dataIndex: 'comment',
    key: 'comment',
    ellipsis: true,
  },
];
