import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import { Alert, App, Breadcrumb, Button, Card, Col, Flex, Row, Typography } from 'antd';
import { GENERATION_WORKFLOW_TITLES, type GenerationWorkflowName } from 'constants/generations';
import { useState } from 'react';
import { useLocation } from 'react-router';
import type { GenerationJobType } from 'types/generations';
import { readGenerationDraft } from '~/helpers/generationDraft';
import { useAuthStore } from '~/pages/(auth)/_store';
import { Link } from '~/router/router';
import { GenerationResultsModal } from './_components/GenerationResultsModal';
import { JobProgress } from './_components/JobProgress';
import { JobsList } from './_components/JobsList';
import { ServiceStatus } from './_components/ServiceStatus';
import { WorkflowForm } from './_components/WorkflowForm';
import { WorkflowModel } from './_components/WorkflowModel';
import { isJobActive } from './_helpers/applyJobEvent';
import { useGenerationJobs } from './_hooks/useGenerationJobs';
import { useGenerationsStatus } from './_hooks/useGenerationsStatus';
import { usePhotoSetOptions } from './_hooks/usePhotoSetOptions';

/** Страница сценария: открывается из бургер-меню, на ней — только его настройки и ход генераций. */
export const GenerationPage = ({ workflow }: { workflow: GenerationWorkflowName }) => {
  const { message } = App.useApp();
  const login = useAuthStore((state) => state.user?.login);
  const status = useGenerationsStatus();
  const { jobs, loading, refresh, upsert } = useGenerationJobs();
  const photoSets = usePhotoSetOptions();
  // фото, отправленные из галереи, — в state навигации
  const location = useLocation();
  const draft = readGenerationDraft(location.state, workflow);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // генерация, чьи результаты открыты в окне
  const [resultsJobId, setResultsJobId] = useState<string | null>(null);

  // у пользователя одна генерация в очереди или в работе — как и проверяет бэкенд
  const ownActiveJob = jobs.find((job) => job.ownerLogin === login && isJobActive(job.status));
  // идущая своя генерация важнее всего; иначе — последняя этого сценария
  const shownJobId =
    selectedId ?? ownActiveJob?.id ?? jobs.find((job) => job.workflow === workflow)?.id ?? null;
  const apiKeyMissing = status.status?.apiKeyConfigured === false;
  const queueUnavailable = status.status?.queueAvailable === false;

  const handleStarted = (job: GenerationJobType) => {
    upsert(job);
    setSelectedId(job.id);
    void message.success(
      job.status === 'queued' && job.queuePosition !== null && job.queuePosition > 1
        ? `Генерация в очереди: место ${job.queuePosition}`
        : 'Генерация запущена',
    );
  };

  return (
    <>
      <Breadcrumb
        items={[
          { title: 'Генерация изображений' },
          { title: GENERATION_WORKFLOW_TITLES[workflow] },
        ]}
      />
      <Typography.Title level={2}>{GENERATION_WORKFLOW_TITLES[workflow]}</Typography.Title>
      <WorkflowModel workflow={workflow} />

      <Flex vertical gap="large">
        <ServiceStatus status={status.status} loading={status.loading} onRefresh={status.refresh} />

        <Row gutter={[24, 24]}>
          <Col xs={24} xl={13}>
            <Card title="Настройки">
              {ownActiveJob ? (
                <Alert
                  type="info"
                  showIcon
                  title="У вас уже есть генерация в очереди или в работе"
                  description="Запускать можно одну за раз: дождитесь окончания или остановите её"
                  style={{ marginBottom: 16 }}
                />
              ) : null}
              <WorkflowForm
                // новые фото из галереи — форма заново, с ними
                key={location.key}
                workflow={workflow}
                photoSets={photoSets.sets}
                photoSetsLoading={photoSets.loading}
                draft={draft}
                disabled={apiKeyMissing || queueUnavailable || Boolean(ownActiveJob)}
                onStarted={handleStarted}
              />
            </Card>
          </Col>

          <Col xs={24} xl={11}>
            <Flex vertical gap="large">
              <Card title="Ход генерации" role="region" aria-label="Ход генерации">
                <JobProgress jobId={shownJobId} onChange={upsert} />
              </Card>
              <Card
                title="Мои последние генерации"
                role="region"
                aria-label="Мои последние генерации"
                extra={
                  <Flex align="center" gap="small">
                    <Link to="/generations/history">Вся история</Link>
                    <Button
                      type="text"
                      icon={<ReloadOutlined />}
                      aria-label="Обновить список генераций"
                      loading={loading}
                      onClick={refresh}
                    />
                  </Flex>
                }
              >
                <JobsList
                  jobs={jobs}
                  loading={loading}
                  selectedId={shownJobId}
                  onSelect={(id) => {
                    setSelectedId(id);
                    setResultsJobId(id);
                  }}
                />
              </Card>
            </Flex>
          </Col>
        </Row>
      </Flex>

      <GenerationResultsModal jobId={resultsJobId} onClose={() => setResultsJobId(null)} />
    </>
  );
};
