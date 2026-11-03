import { useLatest } from 'ahooks';
import { Alert, App, Card, Col, Empty, Flex, Row, Spin, Typography } from 'antd';
import { PHOTO_MAX_SIZE_MB, PHOTO_STORAGE_LIMIT_GB } from 'constants/gallery';
import { useSearchParams } from 'react-router';
import type { PhotoSetType, PhotoType } from 'types/gallery';
import { deleteGeneration, deletePhoto } from './_api';
import { NewPhotoSetForm } from './_components/NewPhotoSetForm';
import { PhotoSelectionBar } from './_components/PhotoSelectionBar';
import { PhotoSetPicker } from './_components/PhotoSetPicker';
import { PhotoViewer } from './_components/PhotoViewer';
import { StorageUsage } from './_components/StorageUsage';
import { UploadProgress } from './_components/UploadProgress';
import { UploadReport } from './_components/UploadReport';
import { ViewSourcePicker } from './_components/ViewSourcePicker';
import { toFilesPath } from './_helpers/filesPath';
import { usePhotoSelection } from './_hooks/usePhotoSelection';
import { usePhotoSet } from './_hooks/usePhotoSet';
import { usePhotoSets } from './_hooks/usePhotoSets';
import { usePhotoSetUpload } from './_hooks/usePhotoSetUpload';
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
  const resultRun = useResultRun(selected?.id ?? null, selectedRun?.id ?? null);
  const archive = useRunArchiveDownload();
  const selection = usePhotoSelection(selected?.id ?? null, details.photoSet?.photos ?? []);
  const upload = usePhotoSetUpload({
    onSetChanged: photoSets.upsert,
    onSetDeleted: photoSets.forget,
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

  const handleDeletePhoto = async (setId: string, photo: PhotoType) => {
    const { set, usage } = await deletePhoto(setId, photo.id);

    photoSets.upsert(set, usage);
    details.forgetPhoto(photo.id, set);
    void message.success(`Фото «${photo.name}» удалено`);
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
            // свой просмотр на каждую генерацию: номер начинается с первого
            <PhotoViewer
              key={selectedRun.id}
              filesPath={toFilesPath(selected.id, selectedRun.id)}
              photos={resultRun.run.files}
              emptyText="Эта генерация ничего не сохранила"
            />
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
                freeBytes={photoSets.usage.limitBytes - photoSets.usage.usedBytes}
                disabled={upload.progress !== null || !photoSets.storageConfigured}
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
      <Typography.Paragraph type="secondary">
        Наборы фотографий — общие для всех пользователей. Загрузите папку с компьютера: из неё
        возьмутся PNG, JPEG и WebP до {PHOTO_MAX_SIZE_MB} МБ, на все наборы — до{' '}
        {PHOTO_STORAGE_LIMIT_GB} ГБ. Из отобранных фото набора можно собрать новый — компактную
        копию в своей папке. Результаты генераций ложатся в results/ набора и видны здесь же — их
        можно скачать одним ZIP. Удалять фото и набор может его автор или администратор, генерацию —
        тот, кто её запустил, или администратор.
      </Typography.Paragraph>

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
                freeBytes={photoSets.usage.limitBytes - photoSets.usage.usedBytes}
                disabled={upload.progress !== null || !photoSets.storageConfigured}
                onSubmit={handleUpload}
              />
              {upload.progress ? (
                <UploadProgress progress={upload.progress} onCancel={upload.cancel} />
              ) : null}
              {upload.report ? (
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
              />
              {renderViewer()}
            </Flex>
          </Card>
        </Col>
      </Row>
    </>
  );
};
