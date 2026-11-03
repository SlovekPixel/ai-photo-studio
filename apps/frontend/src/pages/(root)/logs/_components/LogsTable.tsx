import { Table, type TableProps } from 'antd';
import { useMemo } from 'react';
import type { SortOrderType } from 'types/common';
import type { LogEntryType, LogsQueryType } from 'types/logs';
import { PAGE_SIZE_OPTIONS } from '../_constants';
import { LogDetails } from './LogDetails';
import { createLogsColumns } from './logsColumns';

interface LogsTableProps {
  logs: LogEntryType[];
  total: number;
  loading: boolean;
  query: LogsQueryType;
  onPageChange: (page: number, pageSize: number) => void;
  onSortChange: (sort: SortOrderType) => void;
}

const renderDetails = (log: LogEntryType) => <LogDetails log={log} />;

export const LogsTable = ({
  logs,
  total,
  loading,
  query,
  onPageChange,
  onSortChange,
}: LogsTableProps) => {
  const columns = useMemo(() => createLogsColumns(query.sort), [query.sort]);

  // страницы и сортировку считает сервер — таблица только сообщает, что выбрал пользователь
  const handleChange: TableProps<LogEntryType>['onChange'] = (
    pagination,
    _filters,
    sorter,
    { action },
  ) => {
    if (action === 'sort' && !Array.isArray(sorter))
      onSortChange(sorter.order === 'ascend' ? 'asc' : 'desc');

    if (action === 'paginate')
      onPageChange(pagination.current ?? 1, pagination.pageSize ?? query.pageSize);
  };

  return (
    <Table<LogEntryType>
      rowKey="id"
      size="small"
      loading={loading}
      dataSource={logs}
      columns={columns}
      scroll={{ x: 'max-content' }}
      expandable={{ expandedRowRender: renderDetails }}
      pagination={{
        current: query.page,
        pageSize: query.pageSize,
        total,
        showSizeChanger: true,
        pageSizeOptions: PAGE_SIZE_OPTIONS,
        showTotal: (count) => `Всего: ${count}`,
      }}
      onChange={handleChange}
    />
  );
};
