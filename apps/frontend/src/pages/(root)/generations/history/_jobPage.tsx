import { App, Breadcrumb, Button, Card, Flex, Result, Spin } from 'antd';
import { GENERATION_PROMPT_WORKFLOWS, GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import { Link, Navigate, useNavigate } from '~/router/router';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { deleteGenerationResult, rerunGenerationTasks } from '../_api';
import { isJobActive } from '../_helpers/applyJobEvent';
import { UPSCALE_PATH, upscaleResultLocation } from '../_helpers/jobResults';
import { useJobProgress } from '../_hooks/useJobProgress';
import { JobHeader } from './_components/JobHeader';
import { ResultsFeed } from './_components/ResultsFeed';

const HISTORY_CRUMB = { title: <Link to="/generations/history">История генераций</Link> };
const UPSCALE_CRUMB = { title: <Link to={UPSCALE_PATH}>Апскейл</Link> };

/** Одна генерация: по каждой задаче — что было на входе и что получилось. Идущая обновляется сама. */
export const GenerationJobPage = ({ id, upscale = false }: { id: string; upscale?: boolean }) => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { job, missing, forgetResult } = useJobProgress(id);
  const setUsage = useStorageUsageStore((state) => state.setUsage);
  const backPath = upscale ? UPSCALE_PATH : '/generations/history';

  const handleDeleted = () => {
    void message.success('Генерация удалена');
    navigate(backPath, { replace: true });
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

  /** Перезапуск выбранных задач — одна новая генерация: на её странице виден ход, а результаты лягут в папку этой. */
  const handleRerun = async (itemIndexes: number[], prompt: string) => {
    const rerun = await rerunGenerationTasks(id, { itemIndexes, prompt });

    void message.success(
      rerun.queuePosition !== null && rerun.queuePosition > 1
        ? `Перезапуск в очереди: место ${rerun.queuePosition}`
        : 'Перезапуск запущен',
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
          <Button type="primary" onClick={() => navigate(backPath)}>
            {upscale ? 'К результатам апскейла' : 'К истории генераций'}
          </Button>
        }
      />
    );

  if (job?.workflow === 'seedvr2-upscale' && !upscale)
    return <Navigate to={upscaleResultLocation(id)} replace />;
  if (job && job.workflow !== 'seedvr2-upscale' && upscale)
    return <Navigate to="/generations/history/:id" params={{ id }} replace />;

  return (
    <>
      <Breadcrumb
        items={[
          upscale ? UPSCALE_CRUMB : HISTORY_CRUMB,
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
