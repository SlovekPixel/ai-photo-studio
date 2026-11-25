import ThunderboltOutlined from '@ant-design/icons/es/icons/ThunderboltOutlined';
import { useLatest, useRequest } from 'ahooks';
import { App, Button, Card, Col, Flex, Row, Typography } from 'antd';
import { useState } from 'react';
import type { LogoRunType } from 'types/logo-overlay';
import { startDownload } from '~/helpers/startDownload';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import { createLogoArchiveTicket, deleteLogoFiles, deleteLogoRun, toLogoArchiveUrl } from './_api';
import { LogoProgress } from './_components/LogoProgress';
import { LogoReport } from './_components/LogoReport';
import { LogoRunPhotos } from './_components/LogoRunPhotos';
import { LogoRunsList } from './_components/LogoRunsList';
import { PhotoPicker } from './_components/PhotoPicker';
import { SamplePreview } from './_components/SamplePreview';
import {
  describeLogoSelection,
  type LogoSelectionType,
  logoSelectionError,
  toLogoSelection,
} from './_helpers/logoSelection';
import { useLogoGeneration } from './_hooks/useLogoGeneration';
import { useLogoRun } from './_hooks/useLogoRun';
import { useLogoRuns } from './_hooks/useLogoRuns';

/**
 * «Добавление логотипа»: пример фото с превью, выбор фото или папки, «Сгенерировать».
 * Фото уходят частями и сразу получают логотип; на сервере остаются только «Результаты» — запуски с фото.
 * Запуск хранится, пока его не удалят; пользователь видит свои, администратор — все.
 */
export const LogoPage = () => {
  const { message } = App.useApp();
  const isAdmin = useIsAdmin();
  const setUsage = useStorageUsageStore((state) => state.setUsage);
  const runs = useLogoRuns();
  // undefined — пользователь ничего не раскрывал и не сворачивал: раскрыт последний запуск
  const [openState, setOpenState] = useState<string | null | undefined>(undefined);
  const openId = openState === undefined ? (runs.runs?.[0]?.id ?? null) : openState;
  const opened = useLogoRun(openId);
  const openIdRef = useLatest(openId);
  const [selection, setSelection] = useState<LogoSelectionType | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const generation = useLogoGeneration({
    onRunCreated: (run) => {
      runs.upsert(run);
      setBusyId(run.id);
      // новый запуск сразу раскрыт: фото появляются по мере обработки
      setOpenState(run.id);
    },
    onRunChanged: (run) => {
      runs.upsert(run);
      if (openIdRef.current === run.id) opened.refresh();
    },
    onRunDeleted: (id) => {
      runs.forget(id);
      setOpenState((current) => (current === id ? undefined : current));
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

  const selectionError = selection ? logoSelectionError(selection) : null;
  const generating = generation.progress !== null || busyId !== null;
  const canGenerate =
    !generating && selection !== null && selection.files.length > 0 && !selectionError;

  const handleGenerate = async () => {
    if (!canGenerate) return;

    const report = await generation.start(selection.files, selection.skipped);
    setBusyId(null);
    // выбор сохраняется, если запуск не начался
    if (report) setSelection(null);
  };

  const handleDeleteRun = async (run: LogoRunType) => {
    const { usage } = await deleteLogoRun(run.id);
    setUsage(usage);
    runs.forget(run.id);
    // удалили раскрытый — раскрывается последний из оставшихся
    if (openId === run.id) setOpenState(undefined);
    void message.success(`Удалено: «${run.name}»`);
  };

  const handleDeleteFiles = async (fileIds: string[]) => {
    if (!openId) return;

    const { usage } = await deleteLogoFiles(openId, fileIds);
    setUsage(usage);
    opened.refresh();
    const run = runs.runs?.find(({ id }) => id === openId);
    if (run) {
      const removed = opened.run?.files.filter(({ id }) => fileIds.includes(id)) ?? [];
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
          <Card title="2. Фото для обработки">
            <Flex vertical gap="middle" align="stretch">
              <Flex vertical gap="small" align="start">
                <PhotoPicker
                  disabled={generating}
                  onChange={(files) => setSelection(toLogoSelection(files))}
                />
                <Typography.Text type={selectionError ? 'danger' : 'secondary'}>
                  {selection
                    ? (selectionError ?? describeLogoSelection(selection))
                    : 'Фото не выбраны'}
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
          <Card title="Результаты">
            <LogoRunsList
              runs={runs.runs ?? (runs.loading ? undefined : [])}
              openId={openId}
              showOwner={isAdmin}
              busyId={busyId}
              downloadingId={archive.loading ? (archive.params[0] ?? null) : null}
              onToggle={(run) => setOpenState(run.id === openId ? null : run.id)}
              onDownload={(run) => archive.run(run.id)}
              onDelete={handleDeleteRun}
              renderPhotos={(run) => (
                <LogoRunPhotos
                  run={opened.run}
                  loading={opened.loading}
                  downloading={archive.loading}
                  onDownload={(fileIds) => archive.run(run.id, fileIds)}
                  onDelete={handleDeleteFiles}
                />
              )}
            />
          </Card>
        </Col>
      </Row>
    </>
  );
};
