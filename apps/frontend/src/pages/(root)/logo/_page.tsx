import { useLatest, useRequest } from 'ahooks';
import { App, Card, Flex, Typography } from 'antd';
import { useState } from 'react';
import { Outlet, useMatch } from 'react-router';
import type { RejectedPhotoType } from 'types/gallery';
import type { LogoRunKindType, LogoRunType } from 'types/logo-overlay';
import {
  type DownloadablePhotoType,
  downloadSelectedPhotos,
} from '~/helpers/downloadSelectedPhotos';
import { startDownload } from '~/helpers/startDownload';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { useStorageUsageStore } from '~/stores/storageUsageStore';
import {
  createLogoArchiveTicket,
  deleteLogoFiles,
  deleteLogoRun,
  getLogoFileBlob,
  type SvgRunInputType,
  toLogoArchiveUrl,
} from './_api';
import { LogoProgress } from './_components/LogoProgress';
import { LogoReport } from './_components/LogoReport';
import { LogoRunPhotos } from './_components/LogoRunPhotos';
import { LogoRunsList } from './_components/LogoRunsList';
import { useLogoGeneration } from './_hooks/useLogoGeneration';
import { useLogoRun } from './_hooks/useLogoRun';
import { useLogoRuns } from './_hooks/useLogoRuns';

export interface LogoWorkspaceContextType {
  generating: boolean;
  generate: (
    files: File[],
    skipped: RejectedPhotoType[],
    svg?: SvgRunInputType,
  ) => Promise<boolean>;
}

/** Запуск и прогресс сохраняются при переходе между обычным логотипом и SVG. */
export const LogoPage = () => {
  const { message } = App.useApp();
  const isAdmin = useIsAdmin();
  const setUsage = useStorageUsageStore((state) => state.setUsage);
  const runs = useLogoRuns();
  const kind = useMatch('/logo/svg') ? 'svg' : 'logo';
  const visibleRuns = runs.runs?.filter((run) => (run.kind ?? 'logo') === kind);
  // undefined — пользователь ничего не раскрывал и не сворачивал: раскрыт последний запуск
  const [openState, setOpenState] = useState<Partial<Record<LogoRunKindType, string | null>>>({});
  const openedId = openState[kind];
  const openId = openedId === undefined ? (visibleRuns?.[0]?.id ?? null) : openedId;
  const opened = useLogoRun(openId);
  const openIdRef = useLatest(openId);
  const [busyId, setBusyId] = useState<string | null>(null);

  const generation = useLogoGeneration({
    onRunCreated: (run) => {
      runs.upsert(run);
      setBusyId(run.id);
      // новый запуск сразу раскрыт: фото появляются по мере обработки
      setOpenState((current) => ({ ...current, [run.kind ?? 'logo']: run.id }));
    },
    onRunChanged: (run) => {
      runs.upsert(run);
      if (openIdRef.current === run.id) opened.refresh();
    },
    onRunDeleted: (id) => {
      runs.forget(id);
      setOpenState((current) => ({
        logo: current.logo === id ? undefined : current.logo,
        svg: current.svg === id ? undefined : current.svg,
      }));
    },
  });

  const archive = useRequest(
    async (runId: string, photos?: DownloadablePhotoType[]) => {
      const downloadArchive = async (fileIds?: string[]) => {
        startDownload(
          toLogoArchiveUrl(runId, (await createLogoArchiveTicket(runId, fileIds)).ticket),
        );
      };

      if (photos) await downloadSelectedPhotos(photos, getLogoFileBlob, downloadArchive);
      else await downloadArchive();
    },
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onError: () => undefined },
  );

  const generating = generation.progress !== null || busyId !== null;

  const generate = async (files: File[], skipped: RejectedPhotoType[], svg?: SvgRunInputType) => {
    const report = await generation.start(files, skipped, svg);
    if (report) setBusyId(null);
    return Boolean(report);
  };

  const handleDeleteRun = async (run: LogoRunType) => {
    const { usage } = await deleteLogoRun(run.id);
    setUsage(usage);
    runs.forget(run.id);
    // удалили раскрытый — раскрывается последний из оставшихся
    if (openId === run.id) setOpenState((current) => ({ ...current, [kind]: undefined }));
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
      <Typography.Title level={2}>
        {kind === 'svg' ? 'Добавление SVG' : 'Добавление логотипа'}
      </Typography.Title>
      <Flex vertical gap="large">
        <Outlet context={{ generating, generate } satisfies LogoWorkspaceContextType} />
        {generation.progress ? (
          <LogoProgress progress={generation.progress} onCancel={generation.cancel} />
        ) : null}
        {generation.report ? (
          <LogoReport report={generation.report} onClose={generation.dismissReport} />
        ) : null}
        <Card title="Результаты">
          <LogoRunsList
            runs={visibleRuns ?? (runs.loading ? undefined : [])}
            openId={openId}
            showOwner={isAdmin}
            busyId={busyId}
            downloadingId={archive.loading ? (archive.params[0] ?? null) : null}
            onToggle={(run) =>
              setOpenState((current) => ({ ...current, [kind]: run.id === openId ? null : run.id }))
            }
            onDownload={(run) => archive.run(run.id)}
            onDelete={handleDeleteRun}
            renderPhotos={(run) => (
              <LogoRunPhotos
                run={opened.run}
                loading={opened.loading}
                downloading={archive.loading}
                onDownload={(photos) => archive.run(run.id, photos)}
                onDelete={handleDeleteFiles}
              />
            )}
          />
        </Card>
      </Flex>
    </>
  );
};
