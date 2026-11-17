import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import { useRequest } from 'ahooks';
import { Alert, App, Button, Descriptions, Flex, Tag, Typography } from 'antd';
import { GENERATION_INPUT_TITLES, GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import dayjs from 'dayjs';
import type { GenerationJobType } from 'types/generations';
import { Link } from '~/router/router';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { deleteGenerationJob, stopGenerationJob } from '../../_api';
import { DATE_TIME_FORMAT, JOB_STATUS_META } from '../../_constants';
import { isJobActive } from '../../_helpers/applyJobEvent';
import { formatDuration } from '../_helpers/historyItems';
import { AuthImage } from './AuthImage';

interface JobHeaderProps {
  job: GenerationJobType;
  onDeleted: () => void;
}

const INPUT_THUMB_HEIGHT = 120;

const formatDate = (date: string | null) => (date ? dayjs(date).format(DATE_TIME_FORMAT) : '—');

/** Итоги генерации: кто, когда, сколько получилось, общий промпт и изображения формы; остановка и удаление. */
export const JobHeader = ({ job, onDeleted }: JobHeaderProps) => {
  const { modal } = App.useApp();
  const active = isJobActive(job.status);
  const { counts } = job;
  // окно ждёт ответа сервера и закрывается само — и при успехе, и при ошибке;
  // текст ошибки уже показан глобальным toast из apiInstance
  const { runAsync: stop, loading: stopping } = useRequest(stopGenerationJob, { manual: true });
  const { runAsync: remove } = useRequest(deleteGenerationJob, { manual: true });
  const refreshUsage = useStorageUsageStore((state) => state.refresh);

  const confirmStop = () =>
    modal.confirm({
      title: job.status === 'queued' ? 'Снять генерацию с очереди?' : 'Остановить генерацию?',
      content: 'Задачи, которые уже в работе, завершатся и сохранятся. Новые не начнутся.',
      okText: 'Остановить',
      okButtonProps: { danger: true },
      cancelText: 'Отмена',
      onOk: () => stop(job.id).catch(() => undefined),
    });

  const confirmDelete = () =>
    modal.confirm({
      title: 'Удалить генерацию?',
      content: `Удалятся запись в истории, ${counts.done > 0 ? `результаты (${counts.done}) в папке results/ набора «${job.results.setName}»` : 'её папка в наборе'} и изображения из формы. Вернуть не получится.`,
      okText: 'Удалить',
      okButtonProps: { danger: true },
      cancelText: 'Отмена',
      onOk: () =>
        remove(job.id).then(
          () => {
            // результаты и изображения формы удалены — шкала в шапке видит освободившееся место сразу
            refreshUsage().catch(() => undefined);
            onDeleted();
          },
          () => undefined,
        ),
    });

  return (
    <Flex vertical gap="middle">
      <Flex justify="space-between" align="center" wrap gap="small">
        <Flex align="center" gap="small" wrap>
          <Typography.Title level={2} style={{ margin: 0 }}>
            {GENERATION_WORKFLOW_TITLES[job.workflow]}
          </Typography.Title>
          <Tag color={JOB_STATUS_META[job.status].color}>
            {JOB_STATUS_META[job.status].label}
            {job.status === 'queued' && job.queuePosition !== null ? ` · ${job.queuePosition}` : ''}
          </Tag>
        </Flex>
        {job.canManage ? (
          active ? (
            <Button
              danger
              icon={<StopOutlined />}
              disabled={job.status === 'stopping'}
              loading={stopping}
              onClick={confirmStop}
            >
              {job.status === 'queued' ? 'Снять с очереди' : 'Остановить'}
            </Button>
          ) : (
            <Button danger icon={<DeleteOutlined />} onClick={confirmDelete}>
              Удалить генерацию
            </Button>
          )
        ) : null}
      </Flex>

      {job.rerunOf ? (
        <Alert
          type="info"
          showIcon
          title={
            <>
              Перезапуск задачи {job.rerunOf.itemIndex + 1}{' '}
              <Link to="/generations/history/:id" params={{ id: job.rerunOf.jobId }}>
                исходной генерации
              </Link>{' '}
              с новым промптом
            </>
          }
          description="Тот же сценарий, те же изображения и настройки. Результат — в папке исходной генерации рядом с прежним"
        />
      ) : null}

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

      <Descriptions
        size="small"
        bordered
        column={{ xs: 1, md: 2, xl: 3 }}
        items={[
          { key: 'owner', label: 'Кто запустил', children: job.ownerLogin },
          { key: 'createdAt', label: 'Поставлена', children: formatDate(job.createdAt) },
          { key: 'startedAt', label: 'Началась', children: formatDate(job.startedAt) },
          { key: 'finishedAt', label: 'Закончилась', children: formatDate(job.finishedAt) },
          {
            key: 'duration',
            label: 'Длительность',
            children:
              job.startedAt && job.finishedAt ? formatDuration(job.startedAt, job.finishedAt) : '—',
          },
          { key: 'total', label: 'Задач', children: counts.total },
          {
            key: 'done',
            label: 'Успешно',
            children: <Typography.Text type="success">{counts.done}</Typography.Text>,
          },
          {
            key: 'failed',
            label: 'С ошибкой',
            children:
              counts.failed > 0 ? (
                <Typography.Text type="danger">{counts.failed}</Typography.Text>
              ) : (
                0
              ),
          },
          ...(counts.skipped > 0
            ? [{ key: 'skipped', label: 'Не запущены', children: counts.skipped }]
            : []),
          {
            key: 'results',
            label: 'Результаты',
            span: 'filled' as const,
            children: job.results.folder ? (
              <Link
                to={{
                  pathname: '/gallery',
                  search: `?set=${job.results.setId}&run=${job.results.runId}`,
                }}
              >
                «{job.results.setName}» → results/{job.results.folder}
              </Link>
            ) : (
              `лягут в results/ набора «${job.results.setName}»`
            ),
          },
          ...(job.width !== null
            ? [{ key: 'width', label: 'Ширина', children: `не меньше ${job.width} px` }]
            : []),
          ...(job.prompt !== null
            ? [
                {
                  key: 'prompt',
                  label: 'Промпт',
                  span: 'filled' as const,
                  children: (
                    <Typography.Paragraph
                      copyable
                      ellipsis={{ rows: 4, expandable: 'collapsible' }}
                      style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}
                    >
                      {job.prompt}
                    </Typography.Paragraph>
                  ),
                },
              ]
            : []),
        ]}
      />

      {job.inputs.length > 0 ? (
        <Flex gap="middle" wrap>
          {job.inputs.map(({ field, name }) => (
            <Flex key={field} vertical gap={4} style={{ width: 180 }}>
              <AuthImage
                path={`generations/jobs/${job.id}/inputs/${field}`}
                alt={`${GENERATION_INPUT_TITLES[field]}: ${name}`}
                height={INPUT_THUMB_HEIGHT}
              />
              <Typography.Text type="secondary" ellipsis={{ tooltip: name }}>
                {GENERATION_INPUT_TITLES[field]}
              </Typography.Text>
            </Flex>
          ))}
        </Flex>
      ) : null}
    </Flex>
  );
};
