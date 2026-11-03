import { Breadcrumb, Card, Typography } from 'antd';
import { HistoryFilters } from './_components/HistoryFilters';
import { HistoryTable } from './_components/HistoryTable';
import { useGenerationsHistory } from './_hooks/useGenerationsHistory';

/** История генераций всех пользователей: кто, что и сколько получилось. */
export const GenerationsHistoryPage = () => {
  const history = useGenerationsHistory();

  return (
    <>
      <Breadcrumb items={[{ title: 'Генерация изображений' }, { title: 'История генераций' }]} />
      <Typography.Title level={2}>История генераций</Typography.Title>
      <Typography.Paragraph type="secondary">
        Генерации всех пользователей. Откройте генерацию, чтобы посмотреть, что было на входе каждой
        задачи — фото, изображения из формы и промпт — и что получилось. Остановить и удалить
        генерацию может её автор или администратор.
      </Typography.Paragraph>

      <Card>
        <HistoryFilters
          filters={history.query}
          loading={history.loading}
          onChange={history.changeFilters}
          onRefresh={history.refresh}
        />
        <HistoryTable
          jobs={history.jobs}
          total={history.total}
          loading={history.loading}
          query={history.query}
          onPageChange={history.changePage}
        />
      </Card>
    </>
  );
};
