import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import { useRequest } from 'ahooks';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Empty,
  Flex,
  Progress,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import dayjs from 'dayjs';
import type { GenerationJobSummaryType, GenerationJobType } from 'types/generations';
import { stopGenerationJob } from '../_api';
import { DATE_TIME_FORMAT, JOB_STATUS_META } from '../_constants';
import { isJobActive } from '../_helpers/applyJobEvent';
import { useJobProgress } from '../_hooks/useJobProgress';
import { Link } from '~/router/router';
import { JobItemsTable } from './JobItemsTable';

interface JobProgressProps {
  jobId: string | null;
  /** Сводка изменилась — например, чтобы обновить строку в списке генераций. */
  onChange: (job: GenerationJobSummaryType) => void;
}

const percent = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0);

const ProgressDetails = ({ job }: { job: GenerationJobType }) => {
  const { counts } = job;

  return (
    <>
      {/* зелёное — готово, красное — с ошибкой; незапущенные полосу не заполняют */}
      <Progress
        percent={percent(counts.done + counts.failed, counts.total)}
        success={{ percent: percent(counts.done, counts.total) }}
        status={
          job.status === 'failed' ? 'exception' : isJobActive(job.status) ? 'active' : 'normal'
        }
        format={() => `${counts.done} из ${counts.total}`}
      />
      <Descriptions
        size="small"
        column={{ xs: 1, sm: 2 }}
        items={[
          { key: 'done', label: 'Готово', children: counts.done },
          { key: 'failed', label: 'С ошибкой', children: counts.failed },
          { key: 'active', label: 'В работе', children: counts.active },
          { key: 'pending', label: 'Ждут очереди', children: counts.pending },
          ...(counts.skipped > 0
            ? [{ key: 'skipped', label: 'Не запущены', children: counts.skipped }]
            : []),
          {
            key: 'createdAt',
            label: 'Поставлена',
            children: `${dayjs(job.createdAt).format(DATE_TIME_FORMAT)}, ${job.ownerLogin}`,
          },
          ...(job.startedAt
            ? [
                {
                  key: 'startedAt',
                  label: 'Началась',
                  children: dayjs(job.startedAt).format(DATE_TIME_FORMAT),
                },
              ]
            : []),
        ]}
      />
      <ResultsLine job={job} />
    </>
  );
};

/** Куда легли результаты: папка генерации в наборе галереи — со ссылкой на неё. */
const ResultsLine = ({ job }: { job: GenerationJobType }) => {
  const { setId, setName, folder } = job.results;

  return (
    <Typography.Text>
      <Typography.Text type="secondary">Результаты: </Typography.Text>
      {folder ? (
        <Link to={{ pathname: '/gallery', search: `?set=${setId}&run=${job.id}` }}>
          «{setName}» → results/{folder}
        </Link>
      ) : (
        `лягут в results/ набора «${setName}»`
      )}
    </Typography.Text>
  );
};

/** Сколько ждать: генерации выполняются по очереди. */
const QueueNotice = ({ position }: { position: number }) => (
  <Alert
    type="info"
    showIcon
    title={`В очереди: место ${position}`}
    description={
      position === 1
        ? 'Начнётся, как только закончится текущая генерация'
        : `Перед ней ещё ${position - 1} — генерации выполняются друг за другом`
    }
  />
);

/** Ход выбранной генерации в реальном времени и её мягкая остановка. */
export const JobProgress = ({ jobId, onChange }: JobProgressProps) => {
  const { modal } = App.useApp();
  const { job, missing } = useJobProgress(jobId, onChange);
  const { runAsync: stop, loading: stopping } = useRequest(stopGenerationJob, {
    manual: true,
    onSuccess: onChange,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  if (!jobId) return <Empty description="Запустите генерацию — здесь будет видно, как она идёт" />;
  if (missing) return <Empty description="Генерация не найдена: её удалили из истории" />;
  if (!job)
    return (
      <Flex justify="center">
        <Spin />
      </Flex>
    );

  const queued = job.status === 'queued';

  // окно ждёт ответа сервера и закрывается само — и при успехе, и при ошибке
  const confirmStop = () =>
    modal.confirm({
      title: queued ? 'Снять генерацию с очереди?' : 'Остановить генерацию?',
      content: queued
        ? 'Она не начнётся, кредиты Comfy не потратятся.'
        : 'Задачи, которые уже в работе, завершатся и сохранятся. Новые не начнутся.',
      okText: queued ? 'Снять с очереди' : 'Остановить',
      okButtonProps: { danger: true },
      cancelText: 'Отмена',
      onOk: () => stop(job.id).catch(() => undefined),
    });

  return (
    <Flex vertical gap="middle">
      <Flex justify="space-between" align="center" wrap gap="small">
        <Flex align="center" gap="small" wrap>
          <Typography.Text strong>{GENERATION_WORKFLOW_TITLES[job.workflow]}</Typography.Text>
          <Tag color={JOB_STATUS_META[job.status].color}>{JOB_STATUS_META[job.status].label}</Tag>
          <Link to="/generations/history/:id" params={{ id: job.id }}>
            Вход и результаты
          </Link>
        </Flex>
        {job.canManage && isJobActive(job.status) ? (
          <Button
            danger
            icon={<StopOutlined />}
            disabled={job.status === 'stopping'}
            loading={stopping}
            onClick={confirmStop}
          >
            {queued ? 'Снять с очереди' : 'Остановить'}
          </Button>
        ) : null}
      </Flex>

      {job.error ? (
        <Alert
          type="error"
          showIcon
          title={job.error.message}
          description={
            job.error.details ? (
              <span style={{ whiteSpace: 'pre-wrap' }}>{job.error.details}</span>
            ) : undefined
          }
        />
      ) : null}
      {queued && job.queuePosition !== null ? <QueueNotice position={job.queuePosition} /> : null}
      {job.status === 'stopping' ? (
        <Alert
          type="info"
          showIcon
          title="Остановка запрошена"
          description="Задачи, которые уже в работе, завершатся и сохранятся. Новые не начнутся."
        />
      ) : null}

      <ProgressDetails job={job} />
      <JobItemsTable items={job.items} />
    </Flex>
  );
};
