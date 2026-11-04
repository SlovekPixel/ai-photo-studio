import { App, Breadcrumb, Button, Card, Flex, Result, Spin } from 'antd';
import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import { Link, useNavigate, useParams } from '~/router/router';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { deleteGenerationResult } from '../_api';
import { useJobProgress } from '../_hooks/useJobProgress';
import { ItemsExplorer } from './_components/ItemsExplorer';
import { JobHeader } from './_components/JobHeader';
import type { NumberedItemType } from './_helpers/historyItems';

const HISTORY_CRUMB = { title: <Link to="/generations/history">История генераций</Link> };

/** Одна генерация: итоги и по каждой задаче — что было на входе и что получилось. Идущая обновляется сама. */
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

  const handleDeleteResult = async ({ result }: NumberedItemType) => {
    if (!result?.fileId) return;

    const { usage } = await deleteGenerationResult(id, result.fileId);

    forgetResult(result.fileId);
    // шкала в шапке видит освободившееся место сразу
    setUsage(usage);
    void message.success(`Результат «${result.name}» удалён`);
  };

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
            <ItemsExplorer
              job={job}
              onDeleteResult={job.canManage ? handleDeleteResult : undefined}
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
