import { Table, type TableColumnsType, Tag, Typography } from 'antd';
import { useMemo } from 'react';
import type { GenerationItemType } from 'types/generations';
import { ITEM_STATUS_META } from '../_constants';

type ItemRowType = GenerationItemType & { number: number };

const STATUS_FILTERS = Object.entries(ITEM_STATUS_META).map(([value, { label }]) => ({
  value,
  text: label,
}));

const COLUMNS: TableColumnsType<ItemRowType> = [
  { title: '№', dataIndex: 'number', width: 64 },
  { title: 'Задача', dataIndex: 'label', ellipsis: { showTitle: true } },
  {
    title: 'Статус',
    dataIndex: 'status',
    width: 170,
    filters: STATUS_FILTERS,
    onFilter: (value, item) => item.status === value,
    render: (status: ItemRowType['status']) => (
      <Tag color={ITEM_STATUS_META[status].color}>{ITEM_STATUS_META[status].label}</Tag>
    ),
  },
  {
    title: 'Ошибка',
    dataIndex: 'error',
    render: (error: ItemRowType['error']) =>
      error ? (
        <>
          <Typography.Text type="danger">{error.message}</Typography.Text>
          {error.details ? (
            <Typography.Paragraph
              type="secondary"
              style={{ marginBottom: 0, whiteSpace: 'pre-wrap', fontSize: 12 }}
            >
              {error.details}
            </Typography.Paragraph>
          ) : null}
        </>
      ) : null,
  },
];

/** Задачи генерации: изображения, промпты или пары — со статусом и причиной ошибки. */
export const JobItemsTable = ({ items }: { items: GenerationItemType[] }) => {
  const rows = useMemo(() => items.map((item, index) => ({ ...item, number: index + 1 })), [items]);

  return (
    <Table<ItemRowType>
      rowKey="number"
      size="small"
      dataSource={rows}
      columns={COLUMNS}
      pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
    />
  );
};
