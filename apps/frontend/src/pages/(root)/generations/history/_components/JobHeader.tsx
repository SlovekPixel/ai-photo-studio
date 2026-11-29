import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import { useRequest } from 'ahooks';
import { Alert, App, Button, Flex, Tag, Typography } from 'antd';
import { CREATIVE_FUNNEL_RESULTS_SET_ID } from 'constants/gallery';
import { getGenerationModel } from 'constants/generations';
import type { GenerationJobType } from 'types/generations';
import { Link } from '~/router/router';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { deleteGenerationJob, stopGenerationJob } from '../../_api';
import { JOB_STATUS_META } from '../../_constants';
import { isJobActive } from '../../_helpers/applyJobEvent';
import { describeRerunTasks, jobTitleOf } from '../../_helpers/jobResults';

interface JobHeaderProps {
  job: GenerationJobType;
  onDeleted: () => void;
}

/** Название и статус генерации, чем она прервалась; остановка и удаление. */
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
      content:
        job.workflow === 'seedvr2-upscale' || job.results.setId === CREATIVE_FUNNEL_RESULTS_SET_ID
          ? 'Запуск и его результаты будут удалены. Вернуть их не получится.'
          : `Удалятся запись в истории, ${counts.done > 0 ? `результаты (${counts.done}) в папке results/ набора «${job.results.setName}»` : 'её папка в наборе'} и изображения из формы. Вернуть не получится.`,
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
            {jobTitleOf(job)}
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

      {job.model ? (
        <Typography.Text type="secondary">
          Версия модели: {getGenerationModel(job.workflow, job.model).title}
        </Typography.Text>
      ) : null}

      {job.rerunOf ? (
        <Alert
          type="info"
          showIcon
          title={
            <>
              Перезапуск {describeRerunTasks(job.rerunOf.itemIndexes)}{' '}
              <Link to="/generations/history/:id" params={{ id: job.rerunOf.jobId }}>
                исходной генерации
              </Link>{' '}
              с новым промптом
            </>
          }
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
    </Flex>
  );
};
