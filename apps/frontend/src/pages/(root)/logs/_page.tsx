import { Card, Typography } from 'antd';
import { LogsFilters } from './_components/LogsFilters';
import { LogsTable } from './_components/LogsTable';
import { useLogs } from './_hooks/useLogs';

export const LogsPage = () => {
  const { query, logs, total, loading, refresh, changeFilters, changeSort, changePage } = useLogs();

  return (
    <>
      <Typography.Title level={2}>Журналирование</Typography.Title>
      <Typography.Paragraph type="secondary">
        Запросы к API и события безопасности за последние 36 часов
      </Typography.Paragraph>
      <Card>
        <LogsFilters loading={loading} onChange={changeFilters} onRefresh={refresh} />
        <LogsTable
          logs={logs}
          total={total}
          loading={loading}
          query={query}
          onPageChange={changePage}
          onSortChange={changeSort}
        />
      </Card>
    </>
  );
};
