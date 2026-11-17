import { useLatest } from 'ahooks';
import { Alert, App, Card, Col, Empty, Flex, Row, Spin, Typography } from 'antd';
import type { GenerationEditWorkflowName } from 'constants/generations';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import type { PhotoSetType, PhotoType, RejectedPhotoType } from 'types/gallery';
import type { GenerationJobType } from 'types/generations';
import { deleteGeneration, deletePhoto, deleteResultFile, renamePhotoSet } from './_api';
import { AddPhotosButton } from './_components/AddPhotosButton';
import { EditJobNotice } from './_components/EditJobNotice';
import { NewPhotoSetForm } from './_components/NewPhotoSetForm';
import { PhotoSelectionBar } from './_components/PhotoSelectionBar';
import { PhotoSetPicker } from './_components/PhotoSetPicker';
import { PhotoViewer } from './_components/PhotoViewer';
import { RenamePhotoSetButton } from './_components/RenamePhotoSetButton';
import { ResultEditModal } from './_components/ResultEditModal';
import { StorageUsage } from './_components/StorageUsage';
import { UploadProgress } from './_components/UploadProgress';
import { UploadReport } from './_components/UploadReport';
import { ViewSourcePicker } from './_components/ViewSourcePicker';
import { toFilesPath } from './_helpers/filesPath';
import { usePhotoSelection } from './_hooks/usePhotoSelection';
import { usePhotoSet } from './_hooks/usePhotoSet';
import { usePhotoSets } from './_hooks/usePhotoSets';
import { usePhotoSetUpload } from './_hooks/usePhotoSetUpload';
import { useResultEdit } from './_hooks/useResultEdit';
import { useResultRun } from './_hooks/useResultRun';
import { useRunArchiveDownload } from './_hooks/useRunArchiveDownload';

const Loading = () => (
  <Flex justify="center">
    <Spin />
  </Flex>
);

export const GalleryPage = () => {
  const { message } = App.useApp();
  const photoSets = usePhotoSets();
  // выбранный набор и генерация — в адресе: ссылка из хода генерации открывает её результаты
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('set');
  // выбранный набор могли удалить — тогда выбор пропадает сам
  const selected = photoSets.sets.find(({ id }) => id === selectedId) ?? null;
  const selectedIdRef = useLatest(selected?.id ?? null);
  const details = usePhotoSet(selected?.id ?? null);
  // генерацию из адреса ищем среди генераций набора: чужая или удалённая не откроется
  const selectedRun =
    details.photoSet?.runs.find(({ id }) => id === searchParams.get('run')) ?? null;
  const selectedRunIdRef = useLatest(selectedRun?.id ?? null);
  const resultRun = useResultRun(selected?.id ?? null, selectedRun?.id ?? null);
  const archive = useRunArchiveDownload();
  const selection = usePhotoSelection(selected?.id ?? null, details.photoSet?.photos ?? []);
  const upload = usePhotoSetUpload({
    onSetChanged: photoSets.upsert,
    onSetDeleted: photoSets.forget,
  });
  // результат, который сейчас правят (окно правки), и готовая правка, к которой перейти
  const [editing, setEditing] = useState<PhotoType | null>(null);
  const [focusResultId, setFocusResultId] = useState<string | null>(null);
  const edit = useResultEdit((job) => {
    // правка легла в папку генерации: у неё и набора новые числа, а в хранилище — меньше места
    if (selectedRunIdRef.current === job.results.runId) resultRun.refresh();
    if (selectedIdRef.current === job.results.setId) details.refresh();
    photoSets.refresh();
  });

  const select = (setId: string | null, runId: string | null = null) => {
    const params = new URLSearchParams();
    if (setId) params.set('set', setId);
    if (setId && runId) params.set('run', runId);

    setSearchParams(params, { replace: true });
  };

  const handleUpload = async (name: string, files: File[]) => {
    const report = await upload.start(name, files);
    if (!report.setId) return;

    // загруженный набор сразу открывается; если его открыли ещё во время загрузки — дочитываем фото
    if (selectedIdRef.current === report.setId) details.refresh();
    else select(report.setId);
  };

  const handleDelete = async (set: PhotoSetType) => {
    await photoSets.remove(set.id);
    select(null);
    void message.success(`Набор «${set.name}» удалён`);
  };

  const handleRename = async (set: PhotoSetType, name: string) => {
    const renamed = await renamePhotoSet(set.id, { name });

    photoSets.upsert(renamed);
    void message.success(`Набор «${set.name}» переименован в «${renamed.name}»`);
  };

  const handleAppend = async (set: PhotoSetType, files: File[], skipped: RejectedPhotoType[]) => {
    const report = await upload.startAppend(set, files, skipped);
    // набор открыт — дочитываем его фото, чтобы новые сразу листались
    if (report.uploaded > 0 && selectedIdRef.current === set.id) details.refresh();
  };

  const handleStartEdit = async (
    runId: string,
    file: PhotoType,
    workflow: GenerationEditWorkflowName,
    prompt: string,
  ) => {
    const job = await edit.start(workflow, { runId, fileId: file.id, prompt });

    setEditing(null);
    setFocusResultId(null);
    void message.success(
      job.queuePosition !== null && job.queuePosition > 1
        ? `Правка в очереди: место ${job.queuePosition}`
        : 'Правка запущена',
    );
  };

  /** Готовая правка — среди результатов её генерации, сразу на экране. */
  const handleShowEdit = (job: GenerationJobType) => {
    select(job.results.setId, job.results.runId);
    setFocusResultId(job.items[0]?.result?.fileId ?? null);
  };

  const handleCloseEdit = () => {
    edit.dismiss();
    setFocusResultId(null);
  };

  const handleDeletePhoto = async (setId: string, photo: PhotoType) => {
    const { set, usage } = await deletePhoto(setId, photo.id);

    photoSets.upsert(set, usage);
    details.forgetPhoto(photo.id, set);
    void message.success(`Фото «${photo.name}» удалено`);
  };

  const handleDeleteResult = async (setId: string, runId: string, file: PhotoType) => {
    const { run, set, usage } = await deleteResultFile(runId, file.id);

    photoSets.upsert(set, usage);
    details.updateRun(run, set);
    resultRun.forgetFile(file.id, run);
    // результатов не осталось — генерации в галерее больше нет, листаем фото набора
    if (run.filesCount === 0) select(setId);
    void message.success(`Результат «${file.name}» удалён`);
  };

  const handleDeleteRun = async (setId: string, runId: string) => {
    await deleteGeneration(runId);

    select(setId);
    details.refresh();
    // у набора меньше генераций, а в хранилище — больше места
    photoSets.refresh();
    void message.success('Генерация удалена');
  };

  const handleCopy = async (sourceSetId: string, name: string) => {
    const report = await upload.startCopy(name, sourceSetId, selection.selected);
    // прервалось — остаёмся в исходном наборе с отбором: его можно повторить
    if (report.outcome !== 'done' || !report.setId) return;

    selection.clear();
    select(report.setId);
  };

  const freeBytes = photoSets.usage.limitBytes - photoSets.usage.usedBytes;
  const uploadDisabled = upload.progress !== null || !photoSets.storageConfigured;
  // ход и итог добавления фото в набор — рядом с набором, остального — у формы нового набора
  const appending = upload.progress?.action === 'append';
  const appendReported = upload.report?.action === 'append';

  const renderViewer = () => {
    if (!selected) return <Empty description="Выберите набор, чтобы листать его фото" />;
    if (!details.photoSet) return <Loading />;

    return (
      <>
        <ViewSourcePicker
          photosCount={details.photoSet.photos.length}
          runs={details.photoSet.runs}
          runId={selectedRun?.id ?? null}
          onChange={(runId) => select(selected.id, runId)}
          onDownload={(runId) => archive.download(selected.id, runId)}
          downloading={archive.downloading}
          onDeleteRun={(runId) => handleDeleteRun(selected.id, runId)}
        />
        {selectedRun ? (
          resultRun.run ? (
            <>
              {/* свой просмотр на каждую генерацию: номер начинается с первого */}
              <PhotoViewer
                key={selectedRun.id}
                filesPath={toFilesPath(selected.id, selectedRun.id)}
                photos={resultRun.run.files}
                emptyText="Эта генерация ничего не сохранила"
                onDelete={
                  selectedRun.canDelete
                    ? (file) => handleDeleteResult(selected.id, selectedRun.id, file)
                    : undefined
                }
                // править результаты могут те же, кто может их удалять
                onEdit={selectedRun.canDelete ? setEditing : undefined}
                editDisabledReason={edit.active ? 'Дождитесь окончания текущей правки' : undefined}
                focusPhotoId={focusResultId}
              />
              <ResultEditModal
                file={editing}
                filesPath={toFilesPath(selected.id, selectedRun.id)}
                runWorkflow={selectedRun.workflow}
                onCancel={() => setEditing(null)}
                onSubmit={(workflow, prompt) =>
                  handleStartEdit(selectedRun.id, editing!, workflow, prompt)
                }
              />
            </>
          ) : (
            <Loading />
          )
        ) : (
          <>
            {details.photoSet.photos.length > 0 ? (
              <PhotoSelectionBar
                sourceName={selected.name}
                totalPhotos={details.photoSet.photos.length}
                selected={selection.selected}
                freeBytes={freeBytes}
                disabled={uploadDisabled}
                onSelectAll={selection.selectAll}
                onClear={selection.clear}
                onCreateSet={(name) => handleCopy(selected.id, name)}
              />
            ) : null}
            <PhotoViewer
              key={selected.id}
              filesPath={toFilesPath(selected.id, null)}
              photos={details.photoSet.photos}
              selection={selection}
              onDelete={
                selected.canManage ? (photo) => handleDeletePhoto(selected.id, photo) : undefined
              }
            />
          </>
        )}
      </>
    );
  };

  return (
    <>
      <Typography.Title level={2}>Галерея</Typography.Title>

      {photoSets.storageConfigured ? null : (
        <Alert
          type="warning"
          showIcon
          title="Хранилище S3 не настроено"
          description="Наборы видны, но фото не загрузить и не открыть. Задайте STORAGE_S3_BUCKET, STORAGE_S3_ACCESS_KEY_ID и STORAGE_S3_SECRET_ACCESS_KEY в .env и перезапустите бэкенд"
          style={{ marginBottom: 24 }}
        />
      )}

      <Row gutter={[24, 24]}>
        <Col xs={24} xl={9}>
          <Card title="Новый набор">
            <Flex vertical gap="large">
              <StorageUsage usage={photoSets.usage} />
              <NewPhotoSetForm
                freeBytes={freeBytes}
                disabled={uploadDisabled}
                onSubmit={handleUpload}
              />
              {upload.progress && !appending ? (
                <UploadProgress progress={upload.progress} onCancel={upload.cancel} />
              ) : null}
              {upload.report && !appendReported ? (
                <UploadReport report={upload.report} onClose={upload.dismissReport} />
              ) : null}
            </Flex>
          </Card>
        </Col>

        <Col xs={24} xl={15}>
          <Card title="Просмотр" role="region" aria-label="Просмотр">
            <Flex vertical gap="large">
              <PhotoSetPicker
                sets={photoSets.sets}
                loading={photoSets.loading}
                selected={selected}
                onSelect={(setId) => select(setId)}
                onRefresh={photoSets.refresh}
                onDelete={handleDelete}
                manageActions={
                  selected ? (
                    <>
                      <AddPhotosButton
                        set={selected}
                        freeBytes={freeBytes}
                        disabled={uploadDisabled}
                        onAdd={(set, files, skipped) => void handleAppend(set, files, skipped)}
                      />
                      <RenamePhotoSetButton set={selected} onRename={handleRename} />
                    </>
                  ) : null
                }
              />
              {upload.progress && appending ? (
                <UploadProgress progress={upload.progress} onCancel={upload.cancel} />
              ) : null}
              {upload.report && appendReported ? (
                <UploadReport report={upload.report} onClose={upload.dismissReport} />
              ) : null}
              {edit.job ? (
                <EditJobNotice job={edit.job} onShow={handleShowEdit} onClose={handleCloseEdit} />
              ) : null}
              {renderViewer()}
            </Flex>
          </Card>
        </Col>
      </Row>
    </>
  );
};
