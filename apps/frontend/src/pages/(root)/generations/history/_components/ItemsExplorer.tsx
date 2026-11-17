import LeftOutlined from '@ant-design/icons/es/icons/LeftOutlined';
import RightOutlined from '@ant-design/icons/es/icons/RightOutlined';
import { useMemoizedFn } from 'ahooks';
import {
  Button,
  Empty,
  Flex,
  Input,
  Segmented,
  Table,
  type TableColumnsType,
  Tag,
  theme,
  Typography,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { GenerationJobType } from 'types/generations';
import { isTypingTarget } from '~/helpers/isTypingTarget';
import { ITEM_STATUS_META } from '../../_constants';
import { ITEMS_PAGE_SIZE } from '../_constants';
import { filterItems, type ItemsFilterType, type NumberedItemType } from '../_helpers/historyItems';
import { ItemViewer } from './ItemViewer';

const COLUMNS: TableColumnsType<NumberedItemType> = [
  { title: '№', dataIndex: 'number', width: 64 },
  { title: 'Задача', dataIndex: 'label', ellipsis: { showTitle: true } },
  {
    title: 'Результат',
    key: 'result',
    ellipsis: { showTitle: true },
    render: (_, { result }) =>
      result ? `${result.name}${result.deleted ? ' — удалён' : ''}` : '—',
  },
  {
    title: 'Статус',
    dataIndex: 'status',
    width: 170,
    render: (status: NumberedItemType['status']) => (
      <Tag color={ITEM_STATUS_META[status].color}>{ITEM_STATUS_META[status].label}</Tag>
    ),
  },
];

const pageOf = (position: number) => Math.floor(position / ITEMS_PAGE_SIZE) + 1;

/**
 * Задачи генерации по одной: вход → результат, стрелки на экране и ← → на клавиатуре.
 * Поиск — по именам файлов задачи; фильтр — готовые или с ошибкой. Список ниже — для быстрого перехода.
 */
interface ItemsExplorerProps {
  job: GenerationJobType;
  /** Удалить результат задачи — автору генерации и администратору. */
  onDeleteResult?: (item: NumberedItemType) => Promise<void>;
  /** Перезапустить задачу с другим промптом — автору закончившейся генерации и администратору. */
  onRerun?: (item: NumberedItemType, prompt: string) => Promise<void>;
}

export const ItemsExplorer = ({ job, onDeleteResult, onRerun }: ItemsExplorerProps) => {
  const { token } = theme.useToken();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ItemsFilterType>('all');
  // номер задачи в генерации, с 1: не меняется от поиска и фильтра
  const [selectedNumber, setSelectedNumber] = useState(1);
  const [page, setPage] = useState(1);

  const visible = useMemo(
    () => filterItems(job.items, filter, search),
    [job.items, filter, search],
  );
  const found = visible.findIndex(({ number }) => number === selectedNumber);
  // выбранная задача не прошла фильтр — показываем первую подходящую
  const position = found === -1 ? 0 : found;
  const current = visible[position];

  const select = useMemoizedFn((nextPosition: number) => {
    const item = visible[nextPosition];
    if (!item) return;

    setSelectedNumber(item.number);
    setPage(pageOf(nextPosition));
  });

  // новый поиск или фильтр — список с начала
  const changeQuery = (next: { search?: string; filter?: ItemsFilterType }) => {
    if (next.search !== undefined) setSearch(next.search);
    if (next.filter !== undefined) setFilter(next.filter);
    setPage(1);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTypingTarget(event.target)) return;

      if (event.key === 'ArrowLeft') select(position - 1);
      else if (event.key === 'ArrowRight') select(position + 1);
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [select, position]);

  const doneCount = job.counts.done;
  const failedCount = job.counts.failed;

  return (
    <Flex vertical gap="large">
      <Flex justify="space-between" align="center" wrap gap="middle">
        <Flex wrap gap="middle" align="center">
          <Input.Search
            allowClear
            placeholder="Поиск по имени файла"
            aria-label="Поиск по имени файла"
            style={{ width: 280 }}
            onChange={(event) => changeQuery({ search: event.target.value })}
          />
          <Segmented<ItemsFilterType>
            value={filter}
            options={[
              { value: 'all', label: `Все (${job.items.length})` },
              { value: 'done', label: `Готово (${doneCount})` },
              { value: 'failed', label: `С ошибкой (${failedCount})` },
            ]}
            onChange={(value) => changeQuery({ filter: value })}
          />
        </Flex>
        <Flex align="center" gap="small">
          <Button
            icon={<LeftOutlined />}
            aria-label="Предыдущая задача"
            disabled={position === 0 || !current}
            onClick={() => select(position - 1)}
          />
          <Typography.Text>
            {current ? `${position + 1} из ${visible.length}` : '0 из 0'}
          </Typography.Text>
          <Button
            icon={<RightOutlined />}
            aria-label="Следующая задача"
            disabled={position >= visible.length - 1}
            onClick={() => select(position + 1)}
          />
        </Flex>
      </Flex>

      {current ? (
        <>
          <Typography.Text type="secondary">
            Задача {current.number}: {current.label}
          </Typography.Text>
          <ItemViewer job={job} item={current} onDeleteResult={onDeleteResult} onRerun={onRerun} />
        </>
      ) : (
        <Empty description="Нет задач под фильтром" />
      )}

      <Table<NumberedItemType>
        rowKey="number"
        size="small"
        dataSource={visible}
        columns={COLUMNS}
        onRow={(item, index) => ({
          style: {
            cursor: 'pointer',
            background: item.number === current?.number ? token.controlItemBgActive : undefined,
          },
          'aria-selected': item.number === current?.number,
          onClick: () => select((page - 1) * ITEMS_PAGE_SIZE + (index ?? 0)),
        })}
        pagination={{
          current: page,
          pageSize: ITEMS_PAGE_SIZE,
          hideOnSinglePage: true,
          showSizeChanger: false,
          onChange: setPage,
        }}
      />
    </Flex>
  );
};
