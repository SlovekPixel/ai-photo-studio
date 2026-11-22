import ThunderboltOutlined from '@ant-design/icons/es/icons/ThunderboltOutlined';
import { useLatest, useRequest } from 'ahooks';
import { App, Button, Card, Col, Flex, Row, Typography } from 'antd';
import { useState } from 'react';
import type { LogoRunType } from 'types/logo-overlay';
import { startDownload } from '~/helpers/startDownload';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { createLogoArchiveTicket, deleteLogoFiles, deleteLogoRun, toLogoArchiveUrl } from './_api';
import { FolderPicker } from './_components/FolderPicker';
import { LogoProgress } from './_components/LogoProgress';
import { LogoReport } from './_components/LogoReport';
import { LogoRunPhotos } from './_components/LogoRunPhotos';
import { LogoRunsTable } from './_components/LogoRunsTable';
import { SamplePreview } from './_components/SamplePreview';
import { describeLogoFolder, type LogoFolderType, logoFolderError } from './_helpers/logoFolder';
import { useLogoGeneration } from './_hooks/useLogoGeneration';
import { useLogoRun } from './_hooks/useLogoRun';
import { useLogoRuns } from './_hooks/useLogoRuns';

/**
 * «Добавление логотипа» — как в приложении ai-logo-added: пример фото с превью, папка, «Сгенерировать».
 * Фото уходят частями и сразу получают логотип; на сервере остаются только результаты — «архивы».
 * Архив хранится, пока его не удалят; пользователь видит свои, администратор — все.
 */
export const LogoPage = () => {
  const { message } = App.useApp();
  const isAdmin = useIsAdmin();
  const setUsage = useStorageUsageStore((state) => state.setUsage);
  const runs = useLogoRuns();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useLogoRun(selectedId);
  const selectedIdRef = useLatest(selectedId);
  const [folder, setFolder] = useState<LogoFolderType | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const generation = useLogoGeneration({
    onRunCreated: (run) => {
      runs.upsert(run);
      setBusyId(run.id);
      // новый архив сразу открыт: фото появляются по мере обработки
      setSelectedId(run.id);
    },
    onRunChanged: (run) => {
      runs.upsert(run);
      if (selectedIdRef.current === run.id) selected.refresh();
    },
    onRunDeleted: (id) => {
      runs.forget(id);
      setSelectedId((current) => (current === id ? null : current));
    },
  });

  const archive = useRequest(
    async (runId: string, fileIds?: string[]) =>
      startDownload(
        toLogoArchiveUrl(runId, (await createLogoArchiveTicket(runId, fileIds)).ticket),
      ),
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onError: () => undefined },
  );

  const folderError = folder ? logoFolderError(folder) : null;
  const generating = generation.progress !== null;
  const canGenerate = !generating && folder !== null && folder.files.length > 0 && !folderError;

  const handleGenerate = async () => {
    if (!folder) return;

    await generation.start(folder.files, folder.skipped);
    setBusyId(null);
    // та же папка ещё раз — новым архивом, но выбрать её нужно заново
    setFolder(null);
  };

  const handleDeleteRun = async (run: LogoRunType) => {
    const { usage } = await deleteLogoRun(run.id);
    setUsage(usage);
    runs.forget(run.id);
    if (selectedId === run.id) setSelectedId(null);
    void message.success(`Архив «${run.name}» удалён`);
  };

  const handleDeleteFiles = async (fileIds: string[]) => {
    if (!selectedId) return;

    const { usage } = await deleteLogoFiles(selectedId, fileIds);
    setUsage(usage);
    selected.refresh();
    const run = runs.runs?.find(({ id }) => id === selectedId);
    if (run) {
      const removed = selected.run?.files.filter(({ id }) => fileIds.includes(id)) ?? [];
      runs.upsert({
        ...run,
        filesCount: run.filesCount - removed.length,
        totalBytes: run.totalBytes - removed.reduce((sum, { size }) => sum + size, 0),
      });
    }
    void message.success(`Удалено фото: ${fileIds.length}`);
  };

  return (
    <>
      <Typography.Title level={2}>Добавление логотипа</Typography.Title>
      <Row gutter={[24, 24]}>
        <Col xs={24} xl={12}>
          <Card title="1. Пример фото">
            <SamplePreview />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="2. Папка с фото">
            <Flex vertical gap="middle" align="stretch">
              <Flex vertical gap="small" align="start">
                <FolderPicker disabled={generating} onChange={setFolder} />
                <Typography.Text type={folderError ? 'danger' : 'secondary'}>
                  {folder ? (folderError ?? describeLogoFolder(folder)) : 'Папка не выбрана'}
                </Typography.Text>
              </Flex>
              <Button
                type="primary"
                icon={<ThunderboltOutlined />}
                disabled={!canGenerate}
                onClick={() => void handleGenerate()}
                style={{ alignSelf: 'start' }}
              >
                Сгенерировать
              </Button>
              {generation.progress ? (
                <LogoProgress progress={generation.progress} onCancel={generation.cancel} />
              ) : null}
              {generation.report ? (
                <LogoReport report={generation.report} onClose={generation.dismissReport} />
              ) : null}
            </Flex>
          </Card>
        </Col>
        <Col span={24}>
          <Card title="Архивы">
            <Flex vertical gap="large">
              <LogoRunsTable
                runs={runs.runs ?? []}
                loading={runs.loading}
                selectedId={selectedId}
                showOwner={isAdmin}
                busyId={generating ? busyId : null}
                downloadingId={archive.loading ? (archive.params[0] ?? null) : null}
                onSelect={(run) => setSelectedId(run.id)}
                onDownload={(run) => archive.run(run.id)}
                onDelete={handleDeleteRun}
              />
              {selectedId ? (
                <LogoRunPhotos
                  run={selected.run}
                  loading={selected.loading}
                  downloading={archive.loading}
                  onDownload={(fileIds) => archive.run(selectedId, fileIds)}
                  onDelete={handleDeleteFiles}
                />
              ) : null}
            </Flex>
          </Card>
        </Col>
      </Row>
    </>
  );
};
