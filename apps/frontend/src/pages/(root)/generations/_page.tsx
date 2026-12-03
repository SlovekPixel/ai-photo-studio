import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import {
  Alert,
  App,
  Breadcrumb,
  Button,
  Card,
  Col,
  Flex,
  Pagination,
  Row,
  Tag,
  Typography,
} from 'antd';
import type { GenerationWorkflowName } from 'constants/generations';
import { useMemo, useState } from 'react';
import type { GenerationJobType } from 'types/generations';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { usePhotoSelection } from '~/hooks/usePhotoSelection';
import { useResultsArchiveDownload } from '~/hooks/useRunArchiveDownload';
import { useAuthStore } from '~/pages/(auth)/_store';
import { Link } from '~/router/router';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import {
  createResultsArchiveTicket,
  deleteGenerationResult,
  getFileBlob,
  rerunGenerationTasks,
} from './_api';
import { JobProgress } from './_components/JobProgress';
import { ResultDetailsModal } from './_components/ResultDetailsModal';
import { ResultsStrip } from './_components/ResultsStrip';
import { ResultsToolbar } from './_components/ResultsToolbar';
import { ServiceStatus } from './_components/ServiceStatus';
import { WorkflowForm } from './_components/WorkflowForm';
import { WorkflowModel } from './_components/WorkflowModel';
import { RECENT_JOBS_COUNT } from './_constants';
import { isJobActive } from './_helpers/applyJobEvent';
import { type FeedTileType, isTileSelectable, toFeedTiles } from './_helpers/resultsFeed';
import { useGenerationJobs } from './_hooks/useGenerationJobs';
import { useGenerationsStatus } from './_hooks/useGenerationsStatus';
import { usePhotoSetOptions } from './_hooks/usePhotoSetOptions';
import { useResultsFeed } from './_hooks/useResultsFeed';
import {
  generationPageTitle,
  generationPath,
  generationSectionOf,
  GENERATION_FAMILY_TITLES,
} from './_navigation';

const queuedMessage = (job: GenerationJobType, started: string) =>
  job.status === 'queued' && job.queuePosition !== null && job.queuePosition > 1
    ? `${started} в очереди: место ${job.queuePosition}`
    : `${started} запущена`;

/** Страница сценария: открывается из бургер-меню, на ней — только его настройки и ход генераций. */
export const GenerationPage = ({ workflow }: { workflow: GenerationWorkflowName }) => {
  const { message } = App.useApp();
  const login = useAuthStore((state) => state.user?.login);
  const userId = useAuthStore((state) => state.user?.id);
  const isAdmin = useIsAdmin();
  const setUsage = useStorageUsageStore((state) => state.setUsage);
  const status = useGenerationsStatus();
  const { jobs, upsert } = useGenerationJobs();
  const upscale = workflow === 'seedvr2-upscale';
  const [resultsPage, setResultsPage] = useState(1);
  const feed = useResultsFeed(workflow, resultsPage);
  const photoSets = usePhotoSetOptions(!upscale && workflow !== 'nbp-funnel');
  const section = generationSectionOf(workflow);
  const title = generationPageTitle(workflow);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // открытая в окне задача: из свежей ленты — идущая обновляется прямо в окне
  const [openedTileId, setOpenedTileId] = useState<string | null>(null);

  const tiles = useMemo(() => toFeedTiles(feed.jobs), [feed.jobs]);
  const selectable = useMemo(() => tiles.filter(isTileSelectable), [tiles]);
  const selection = usePhotoSelection(`${workflow}:${resultsPage}`, selectable);
  const archive = useResultsArchiveDownload(createResultsArchiveTicket, getFileBlob);
  const openedTile = tiles.find(({ id }) => id === openedTileId) ?? null;

  // у пользователя одна генерация в очереди или в работе — как и проверяет бэкенд
  const ownActiveJob = jobs.find((job) => job.ownerLogin === login && isJobActive(job.status));
  // идущая своя генерация важнее всего; иначе — последняя этого сценария
  const shownJobId =
    selectedId ?? ownActiveJob?.id ?? jobs.find((job) => job.workflow === workflow)?.id ?? null;
  const apiKeyMissing = status.status?.apiKeyConfigured === false;
  const queueUnavailable = status.status?.queueAvailable === false;

  /** Новая генерация — в «Ход генерации» и, если она этого сценария, в ленту. */
  const follow = (job: GenerationJobType) => {
    upsert(job);
    setSelectedId(job.id);
    if (resultsPage === 1) feed.reload();
    else setResultsPage(1);
  };

  const handleStarted = (job: GenerationJobType) => {
    follow(job);
    void message.success(queuedMessage(job, 'Генерация'));
  };

  /** Перегенерация задач одной генерации — новая генерация в очереди, её результаты лягут рядом с прежними. */
  const handleRerun = async (picked: FeedTileType[], prompt: string) => {
    const rerun = await rerunGenerationTasks(picked[0]!.job.id, {
      itemIndexes: picked.map(({ index }) => index),
      prompt,
    });

    follow(rerun);
    selection.clear();
    setOpenedTileId(null);
    void message.success(queuedMessage(rerun, 'Перегенерация'));
  };

  const handleDelete = async (picked: FeedTileType[]) => {
    for (const { job, fileId } of picked) {
      const { usage } = await deleteGenerationResult(job.id, fileId!);

      feed.markDeleted(job.id, new Set([fileId!]));
      // шкала в шапке видит освободившееся место сразу
      setUsage(usage);
    }

    selection.clear();
    void message.success(`Удалено результатов: ${picked.length}`);
  };

  // пользователю — свои генерации, администратору — всех
  const feedTitle = upscale
    ? 'Результаты'
    : isAdmin
      ? 'Последние генерации'
      : 'Мои последние генерации';

  return (
    <>
      <Breadcrumb items={[{ title: 'Генерация изображений' }, { title }]} />
      <Typography.Title level={2}>{title}</Typography.Title>
      {section.workflows.length > 1 ? (
        <Flex
          component="nav"
          aria-label="Семейство модели"
          gap="small"
          wrap
          style={{ marginBottom: 24 }}
        >
          {section.workflows.map((variant) => (
            <Link
              key={variant}
              to={generationPath(variant)}
              aria-current={variant === workflow ? 'page' : undefined}
            >
              <Tag
                color={variant === workflow ? 'purple' : undefined}
                style={{ padding: '4px 12px', fontSize: 14, marginInlineEnd: 0 }}
              >
                {GENERATION_FAMILY_TITLES[variant]}
              </Tag>
            </Link>
          ))}
        </Flex>
      ) : null}
      {upscale ? <WorkflowModel workflow={workflow} /> : null}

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
                key={`${userId}:${workflow}`}
                userId={userId}
                workflow={workflow}
                photoSets={photoSets.sets}
                photoSetsLoading={photoSets.loading}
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
                title={feedTitle}
                role="region"
                aria-label={feedTitle}
                extra={
                  <Flex align="center" gap="small">
                    {upscale ? null : <Link to="/generations/history">Вся история</Link>}
                    <Button
                      type="text"
                      icon={<ReloadOutlined />}
                      aria-label="Обновить ленту"
                      loading={feed.loading}
                      onClick={feed.reload}
                    />
                  </Flex>
                }
              >
                {selection.selected.length > 0 ? (
                  <ResultsToolbar
                    selected={selection.selected}
                    downloading={archive.downloading}
                    onClear={selection.clear}
                    onRerun={handleRerun}
                    onDownload={archive.download}
                    onDelete={handleDelete}
                  />
                ) : null}
                <ResultsStrip
                  key={resultsPage}
                  jobs={feed.jobs}
                  tiles={tiles}
                  loading={feed.loading}
                  selection={selection}
                  onOpen={(tile) => setOpenedTileId(tile.id)}
                />
                {upscale && feed.total > RECENT_JOBS_COUNT ? (
                  <Pagination
                    current={resultsPage}
                    pageSize={RECENT_JOBS_COUNT}
                    total={feed.total}
                    onChange={setResultsPage}
                    showSizeChanger={false}
                    style={{ marginTop: 16 }}
                  />
                ) : null}
              </Card>
            </Flex>
          </Col>
        </Row>
      </Flex>

      <ResultDetailsModal
        tile={openedTile}
        tiles={tiles}
        onNavigate={(tile) => setOpenedTileId(tile.id)}
        onClose={() => setOpenedTileId(null)}
        onRerun={(tile, prompt) => handleRerun([tile], prompt)}
      />
    </>
  );
};
