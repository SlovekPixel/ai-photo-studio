import { Table, type TableColumnsType, Tag, Typography } from 'antd';
import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import dayjs from 'dayjs';
import type { GenerationJobsQueryType, GenerationJobSummaryType } from 'types/generations';
import { Link, useNavigate } from '~/router/router';
import { DATE_TIME_FORMAT, JOB_STATUS_META } from '../../_constants';
import { jobTitleOf } from '../../_helpers/jobResults';
import { HISTORY_PAGE_SIZE_OPTIONS } from '../_constants';
import { formatDuration } from '../_helpers/historyItems';

interface HistoryTableProps {
  jobs: GenerationJobSummaryType[];
  total: number;
  loading: boolean;
  query: GenerationJobsQueryType;
  onPageChange: (page: number, pageSize: number) => void;
}

const COLUMNS: TableColumnsType<GenerationJobSummaryType> = [
  {
    title: 'Название',
    key: 'name',
    render: (_, job) => (
      // ссылка — чтобы открыть с клавиатуры и в новой вкладке; вся строка тоже кликабельна
      <Link
        to="/generations/history/:id"
        params={{ id: job.id }}
        onClick={(event) => event.stopPropagation()}
      >
        {jobTitleOf(job)}
      </Link>
    ),
  },
  {
    title: 'Запущена',
    dataIndex: 'createdAt',
    render: (createdAt: string) => dayjs(createdAt).format(DATE_TIME_FORMAT),
  },
  {
    title: 'Сценарий',
    dataIndex: 'workflow',
    render: (workflow: GenerationJobSummaryType['workflow'], { rerunOf }) => (
      <>
        {GENERATION_WORKFLOW_TITLES[workflow]}
        {rerunOf ? (
          <Typography.Text type="secondary">
            {' '}
            · перезапуск задачи {rerunOf.itemIndex + 1}
          </Typography.Text>
        ) : null}
      </>
    ),
  },
  { title: 'Кто запустил', dataIndex: 'ownerLogin' },
  {
    title: 'Набор',
    key: 'set',
    render: (_, { results }) => results.setName,
  },
  {
    title: 'Задач',
    key: 'total',
    align: 'right',
    render: (_, { counts }) => counts.total,
  },
  {
    title: 'Успешно',
    key: 'done',
    align: 'right',
    render: (_, { counts }) => <Typography.Text type="success">{counts.done}</Typography.Text>,
  },
  {
    title: 'Ошибок',
    key: 'failed',
    align: 'right',
    render: (_, { counts }) =>
      counts.failed > 0 ? <Typography.Text type="danger">{counts.failed}</Typography.Text> : 0,
  },
  {
    title: 'Статус',
    dataIndex: 'status',
    render: (status: GenerationJobSummaryType['status'], job) => (
      <Tag color={JOB_STATUS_META[status].color}>
        {JOB_STATUS_META[status].label}
        {status === 'queued' && job.queuePosition !== null ? ` · ${job.queuePosition}` : ''}
      </Tag>
    ),
  },
  {
    title: 'Длительность',
    key: 'duration',
    render: (_, { startedAt, finishedAt }) =>
      startedAt && finishedAt ? formatDuration(startedAt, finishedAt) : '—',
  },
];

/** История генераций: строка открывает генерацию — что было на входе и что получилось. */
export const HistoryTable = ({ jobs, total, loading, query, onPageChange }: HistoryTableProps) => {
  const navigate = useNavigate();

  return (
    <Table<GenerationJobSummaryType>
      rowKey="id"
      size="small"
      loading={loading}
      dataSource={jobs}
      columns={COLUMNS}
      scroll={{ x: 'max-content' }}
      onRow={(job) => ({
        style: { cursor: 'pointer' },
        onClick: () => navigate('/generations/history/:id', { params: { id: job.id } }),
      })}
      pagination={{
        current: query.page,
        pageSize: query.pageSize,
        total,
        showSizeChanger: true,
        pageSizeOptions: HISTORY_PAGE_SIZE_OPTIONS,
        showTotal: (count) => `Всего: ${count}`,
        onChange: onPageChange,
      }}
    />
  );
};
