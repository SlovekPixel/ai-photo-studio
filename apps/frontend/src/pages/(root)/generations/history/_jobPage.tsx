import { App, Breadcrumb, Button, Card, Flex, Result, Spin } from 'antd';
import { GENERATION_PROMPT_WORKFLOWS, GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import { Link, useNavigate, useParams } from '~/router/router';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { deleteGenerationResult, rerunGenerationTask } from '../_api';
import { isJobActive } from '../_helpers/applyJobEvent';
import { useJobProgress } from '../_hooks/useJobProgress';
import { JobHeader } from './_components/JobHeader';
import { ResultsFeed } from './_components/ResultsFeed';
import type { NumberedItemType } from './_helpers/historyItems';

const HISTORY_CRUMB = { title: <Link to="/generations/history">История генераций</Link> };

/** Одна генерация: по каждой задаче — что было на входе и что получилось. Идущая обновляется сама. */
export const GenerationJobPage = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { id } = useParams('/generations/history/:id');
  const { job, missing, forgetResult } = useJobProgress(id);
  const setUsage = useStorageUsageStore((state) => state.setUsage);

  const handleDeleted = () => {
    void message.success('Генерация удалена');
    navigate('/generations/history', { replace: true });
  };

  /** Выбранные результаты — по одному: удалённые сразу пропадают, даже если следующий не удалится. */
  const handleDeleteResults = async (fileIds: string[]) => {
    for (const fileId of fileIds) {
      const { usage } = await deleteGenerationResult(id, fileId);

      forgetResult(fileId);
      // шкала в шапке видит освободившееся место сразу
      setUsage(usage);
    }

    void message.success(`Удалено результатов: ${fileIds.length}`);
  };

  /** Перезапуск — новая генерация: на её странице виден ход, а результат ляжет в папку этой. */
  const handleRerun = async ({ number }: NumberedItemType, prompt: string) => {
    const rerun = await rerunGenerationTask(id, number - 1, { prompt });

    void message.success(
      rerun.queuePosition !== null && rerun.queuePosition > 1
        ? `Перезапуск задачи ${number} в очереди: место ${rerun.queuePosition}`
        : `Задача ${number} перезапущена`,
    );
    navigate('/generations/history/:id', { params: { id: rerun.id } });
  };

  // задачи закончившейся генерации с промптом перезапускают её автор и администратор
  const canRerun =
    job?.canManage &&
    !isJobActive(job.status) &&
    GENERATION_PROMPT_WORKFLOWS.includes(job.workflow);

  if (missing)
    return (
      <Result
        status="404"
        title="Генерация не найдена"
        subTitle="Её удалили из истории"
        extra={
          <Button type="primary" onClick={() => navigate('/generations/history')}>
            К истории генераций
          </Button>
        }
      />
    );

  return (
    <>
      <Breadcrumb
        items={[
          HISTORY_CRUMB,
          { title: job ? GENERATION_WORKFLOW_TITLES[job.workflow] : 'Генерация' },
        ]}
      />
      {job ? (
        <Flex vertical gap="large" style={{ marginTop: 16 }}>
          <JobHeader job={job} onDeleted={handleDeleted} />
          <Card title="Вход и результат" role="region" aria-label="Вход и результат">
            <ResultsFeed
              // свой выбор у каждой генерации: перешли к перезапуску — с чистого листа
              key={job.id}
              job={job}
              onDeleteResults={job.canManage ? handleDeleteResults : undefined}
              onRerun={canRerun ? handleRerun : undefined}
            />
          </Card>
        </Flex>
      ) : (
        <Flex justify="center" style={{ marginTop: 48 }}>
          <Spin />
        </Flex>
      )}
    </>
  );
};
