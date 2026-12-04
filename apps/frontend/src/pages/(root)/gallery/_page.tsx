import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import EditOutlined from '@ant-design/icons/es/icons/EditOutlined';
import MoreOutlined from '@ant-design/icons/es/icons/MoreOutlined';
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import SendOutlined from '@ant-design/icons/es/icons/SendOutlined';
import UploadOutlined from '@ant-design/icons/es/icons/UploadOutlined';
import { useLatest } from 'ahooks';
import {
  Alert,
  App,
  Breadcrumb,
  Button,
  Card,
  Col,
  Dropdown,
  Empty,
  Flex,
  type MenuProps,
  Row,
  Spin,
  Tag,
  Typography,
} from 'antd';
import {
  GALLERY_SECTIONS,
  GALLERY_SECTION_TITLES,
  type GallerySectionName,
  PHOTO_DELETE_BATCH_MAX_FILES,
} from 'constants/gallery';
import { MIXED_SOURCE_MAX_PHOTOS } from 'constants/generations';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import type {
  CategoryType,
  PhotoSetLocationType,
  PhotoSetType,
  PhotoType,
  RejectedPhotoType,
  ResultRunType,
} from 'types/gallery';
import { PhotoGrid } from '~/components/photos/PhotoGrid';
import { SelectionBar } from '~/components/photos/SelectionBar';
import type { GalleryPhotoRefType } from '~/helpers/generationDraft';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { usePhotoSelection } from '~/hooks/usePhotoSelection';
import { useRunArchiveDownload } from '~/hooks/useRunArchiveDownload';
import { Link } from '~/router/router';
import {
  createCategory,
  createPhotoSet,
  createRunArchiveTicket,
  deleteCategory,
  deleteGeneration,
  deletePhotos,
  deleteResultFile,
  getFileBlob,
  renameCategory,
  renamePhotoSet,
} from './_api';
import { AddPhotosButton } from './_components/AddPhotosButton';
import { FolderTree } from './_components/FolderTree';
import { NameModal } from './_components/NameModal';
import { SendToGenerationModal } from './_components/SendToGenerationModal';
import { UploadProgress } from './_components/UploadProgress';
import { UploadReport } from './_components/UploadReport';
import { UploadSetModal } from './_components/UploadSetModal';
import { ViewSourcePicker } from './_components/ViewSourcePicker';
import { toFilesPath } from './_helpers/filesPath';
import {
  ancestorsOf,
  childrenOf,
  folderFromParams,
  folderKey,
  folderTitle,
  folderToParams,
  type GalleryFolderType,
  ROOT_FOLDER,
  uploadLocationOf,
} from './_helpers/galleryFolders';
import { usePhotoSet } from './_hooks/usePhotoSet';
import { useGallerySelection } from './_hooks/useGallerySelection';
import { usePhotoSets } from './_hooks/usePhotoSets';
import { usePhotoSetUpload } from './_hooks/usePhotoSetUpload';
import { useResultRun } from './_hooks/useResultRun';

/** Открытое окно: имя подкатегории или набора, загрузка набора, отправка в генерацию. */
type DialogType =
  | { kind: 'newCategory' }
  | { kind: 'renameCategory'; category: CategoryType }
  | { kind: 'renameSet'; set: PhotoSetType }
  | { kind: 'upload'; folder: GalleryFolderType; location: PhotoSetLocationType }
  | { kind: 'send'; photos: GalleryPhotoRefType[]; section: GallerySectionName };

interface OpenOptionsType {
  runId?: string | null;
  /** Папки больше нет — шаг назад в браузере не должен вести в неё. */
  replace?: boolean;
}

const NO_PHOTOS: PhotoType[] = [];
const TREE_CARD_STYLES = { body: { maxHeight: 'calc(100vh - 120px)', overflow: 'auto' } };

const Loading = () => (
  <Flex justify="center">
    <Spin />
  </Flex>
);

const folderHref = (folder: GalleryFolderType) => ({
  pathname: '/gallery' as const,
  search: `?${folderToParams(folder).toString()}`,
});

const menuItems = (onRename: () => void, onDelete: () => void): MenuProps['items'] => [
  { key: 'rename', icon: <EditOutlined />, label: 'Переименовать', onClick: onRename },
  { key: 'delete', icon: <DeleteOutlined />, label: 'Удалить', danger: true, onClick: onDelete },
];

const MoreMenu = ({ items }: { items: MenuProps['items'] }) => (
  <Dropdown menu={{ items }} trigger={['click']}>
    <Button icon={<MoreOutlined />} aria-label="Ещё" />
  </Dropdown>
);

export const GalleryPage = ({ userId }: { userId: string }) => {
  const { message, modal } = App.useApp();
  const isAdmin = useIsAdmin();
  const photoSets = usePhotoSets();
  const { categories, sets } = photoSets;
  const setsById = useMemo(() => new Map(sets.map((set) => [set.id, set])), [sets]);
  // открытая папка и генерация — в адресе: «назад» в браузере ведёт в прежнюю папку,
  // а ссылка из хода генерации открывает её результаты
  const [searchParams, setSearchParams] = useSearchParams();
  const folder = folderFromParams(searchParams, categories, sets);
  const openSet = folder.kind === 'set' ? folder.set : null;
  const openSetIdRef = useLatest(openSet?.id ?? null);
  const details = usePhotoSet(openSet?.id ?? null);
  // генерацию из адреса ищем среди генераций набора: чужая или удалённая не откроется
  const selectedRun =
    details.photoSet?.runs.find(({ id }) => id === searchParams.get('run')) ?? null;
  const resultRun = useResultRun(openSet?.id ?? null, selectedRun?.id ?? null);
  const archive = useRunArchiveDownload(createRunArchiveTicket, getFileBlob);
  const shownPhotos = selectedRun
    ? (resultRun.run?.files ?? NO_PHOTOS)
    : (details.photoSet?.photos ?? NO_PHOTOS);
  const viewScope = openSet ? `${openSet.id}:${selectedRun?.id ?? 'photos'}` : null;
  const resultSelection = usePhotoSelection(
    selectedRun?.id ?? null,
    selectedRun ? shownPhotos : NO_PHOTOS,
  );
  const gallerySelection = useGallerySelection(
    userId,
    openSet,
    details.photoSet?.photos,
    setsById,
    (section) => {
      void message.warning({
        key: 'library-selection-section-conflict',
        content: `Нельзя смешивать фото из разных разделов. Снимите галочки в разделе «${GALLERY_SECTION_TITLES[section]}» или очистите подборку.`,
      });
    },
  );
  const selection = selectedRun ? resultSelection : gallerySelection;
  const pickedBySection = useMemo(() => {
    const sections = { product: [] as GalleryPhotoRefType[], wb: [] as GalleryPhotoRefType[] };
    for (const photo of gallerySelection.all) {
      const section = setsById.get(photo.setId)?.section ?? photo.section;
      if (section) sections[section].push(photo);
    }

    return GALLERY_SECTIONS.map((section) => {
      const photos = sections[section];
      const counts = new Map<string, number>();
      for (const photo of photos) {
        const categoryId = setsById.get(photo.setId)?.categoryId;
        if (!categoryId) continue;
        counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1);
      }
      return {
        section,
        photos,
        categories: categories.flatMap(({ id, name }) => {
          const count = counts.get(id);
          return count ? [{ id, name, count }] : [];
        }),
      };
    });
  }, [setsById, categories, gallerySelection.all]);
  const activePicks = pickedBySection.filter(({ photos }) => photos.length > 0);
  const picked =
    activePicks.length === 1
      ? activePicks[0]!.photos.filter(({ setId }) => setsById.has(setId))
      : [];
  const overMixedLimit =
    picked.length > MIXED_SOURCE_MAX_PHOTOS && new Set(picked.map(({ setId }) => setId)).size > 1;
  const upload = usePhotoSetUpload({
    onSetChanged: photoSets.upsert,
    onSetDeleted: photoSets.forget,
  });
  const [dialog, setDialog] = useState<DialogType | null>(null);
  const closeDialog = () => setDialog(null);

  const open = (target: GalleryFolderType, { runId = null, replace }: OpenOptionsType = {}) => {
    const params = folderToParams(target);
    if (target.kind === 'set' && runId) params.set('run', runId);

    setSearchParams(params, { replace });
  };
  const parentOf = (target: GalleryFolderType) =>
    ancestorsOf(target, categories).at(-1) ?? ROOT_FOLDER;

  const freeBytes = photoSets.usage.limitBytes - photoSets.usage.usedBytes;
  const uploadDisabled = upload.progress !== null || !photoSets.storageConfigured;

  const handleCreateCategory = async (name: string) => {
    await createCategory({ name });
    await photoSets.refreshAfterCategoryChange();
  };

  const handleRenameCategory = async (category: CategoryType, name: string) => {
    await renameCategory(category.id, { name });
    await photoSets.refreshAfterCategoryChange();
  };

  const confirmDeleteCategory = (section: GallerySectionName, category: CategoryType) =>
    modal.confirm({
      title: `Удалить «${category.name}»?`,
      content: 'Подкатегория пропадёт из обоих разделов',
      okText: 'Удалить',
      okButtonProps: { danger: true },
      cancelText: 'Отмена',
      onOk: async () => {
        try {
          await deleteCategory(category.id);
          await photoSets.refreshAfterCategoryChange();
          open({ kind: 'section', section }, { replace: true });
        } catch {
          // текст ошибки (в ней есть наборы) уже показан глобальным toast из apiInstance
        }
      },
    });

  /** Новый набор создаётся пустым и сразу открывается, фото идут следом — с ходом загрузки. */
  const handleUpload = async (
    parent: GalleryFolderType,
    location: PhotoSetLocationType,
    name: string,
    files: File[],
  ) => {
    // ошибка (название занято) — исключением: окно загрузки остаётся заполненным
    const set = await createPhotoSet({ ...location, name });
    photoSets.upsert(set);
    open({ kind: 'set', set });

    void upload.start(set, files).then((report) => {
      const stillOpen = openSetIdRef.current === set.id;
      // не прошло ни одно фото — пустой набор удалён, возвращаемся туда, где его создавали.
      // Если он пропал раньше, чем открылся, страница и так покажет его подкатегорию: она есть в адресе
      if (!report.setId) {
        if (stillOpen) open(parent, { replace: true });
        return;
      }
      if (stillOpen) details.refresh();
    });
  };

  const handleAppend = async (set: PhotoSetType, files: File[], skipped: RejectedPhotoType[]) => {
    const report = await upload.startAppend(set, files, skipped);
    if (report.uploaded > 0 && openSetIdRef.current === set.id) details.refresh();
  };

  const handleRenameSet = async (set: PhotoSetType, name: string) => {
    photoSets.upsert(await renamePhotoSet(set.id, { name }));
  };

  const confirmDeleteSet = (set: PhotoSetType) =>
    modal.confirm({
      title: `Удалить «${set.name}»?`,
      content: 'Фото и результаты генераций удалятся безвозвратно',
      okText: 'Удалить',
      okButtonProps: { danger: true },
      cancelText: 'Отмена',
      onOk: async () => {
        try {
          const parent = parentOf({ kind: 'set', set });
          await photoSets.remove(set.id);
          gallerySelection.forgetSet(set.id);
          open(parent, { replace: true });
        } catch {
          // текст ошибки уже показан глобальным toast из apiInstance
        }
      },
    });

  /** Выбранные фото набора — частями: за запрос бэкенд удаляет не больше PHOTO_DELETE_BATCH_MAX_FILES. */
  const handleDeletePhotos = async (set: PhotoSetType) => {
    const ids = gallerySelection.selected.map(({ id }) => id);

    for (let start = 0; start < ids.length; start += PHOTO_DELETE_BATCH_MAX_FILES) {
      const photoIds = ids.slice(start, start + PHOTO_DELETE_BATCH_MAX_FILES);
      const result = await deletePhotos(set.id, { photoIds });

      // удалённые часть за частью сразу пропадают из сетки — даже если следующая часть не пройдёт
      photoSets.upsert(result.set, result.usage);
      if (openSetIdRef.current === set.id) details.forgetPhotos(photoIds, result.set);
      gallerySelection.forgetPhotos(set.id, photoIds);
    }

    void message.success(`Удалено фото: ${ids.length}`);
  };

  /** Выбранные результаты генерации — по одному, как и на странице истории. */
  const handleDeleteResults = async (run: ResultRunType) => {
    const files = resultSelection.selected;
    let left = run.filesCount;

    for (const file of files) {
      const result = await deleteResultFile(run.id, file.id);

      photoSets.upsert(result.set, result.usage);
      details.updateRun(result.run, result.set);
      resultRun.forgetFile(file.id, result.run);
      left = result.run.filesCount;
    }

    resultSelection.clear();
    // результатов не осталось — генерации в галерее больше нет, показываем фото набора
    if (left === 0 && openSet) open({ kind: 'set', set: openSet }, { replace: true });
    void message.success(`Удалено результатов: ${files.length}`);
  };

  const handleDeleteRun = async (set: PhotoSetType, runId: string) => {
    await deleteGeneration(runId);

    open({ kind: 'set', set }, { replace: true });
    details.refresh();
    // у набора меньше генераций, а в хранилище — больше места
    photoSets.refresh();
    void message.success('Генерация удалена');
  };

  const renderActions = () => {
    if (!isAdmin) return null;

    switch (folder.kind) {
      case 'root':
        return null;
      case 'section':
        return (
          <Button icon={<PlusOutlined />} onClick={() => setDialog({ kind: 'newCategory' })}>
            Новая подкатегория
          </Button>
        );
      case 'category':
      case 'wbFolder': {
        const location = uploadLocationOf(folder);

        return (
          <Flex gap="small">
            {location ? (
              <Button
                type="primary"
                icon={<UploadOutlined />}
                disabled={uploadDisabled}
                onClick={() => setDialog({ kind: 'upload', folder, location })}
              >
                {location.section === 'product' ? 'Загрузить артикул' : 'Загрузить папку'}
              </Button>
            ) : null}
            {folder.kind === 'category' ? (
              <MoreMenu
                items={menuItems(
                  () => setDialog({ kind: 'renameCategory', category: folder.category }),
                  () => confirmDeleteCategory(folder.section, folder.category),
                )}
              />
            ) : null}
          </Flex>
        );
      }
      case 'set': {
        const { set } = folder;
        if (!set.canManage) return null;

        return (
          <Flex gap="small">
            <AddPhotosButton
              set={set}
              freeBytes={freeBytes}
              disabled={uploadDisabled}
              onAdd={(target, files, skipped) => void handleAppend(target, files, skipped)}
            />
            <MoreMenu
              items={menuItems(
                () => setDialog({ kind: 'renameSet', set }),
                () => confirmDeleteSet(set),
              )}
            />
          </Flex>
        );
      }
    }
  };

  const renderSet = (set: PhotoSetType) => {
    if (!details.photoSet) return <Loading />;

    const { photos, runs } = details.photoSet;
    const pathOf = ({ id }: PhotoType) => `${toFilesPath(set.id, selectedRun?.id ?? null)}/${id}`;
    const runLoading = selectedRun !== null && !resultRun.run;
    const deleteSelected = selectedRun
      ? selectedRun.canDelete
        ? () => handleDeleteResults(selectedRun)
        : undefined
      : set.canManage
        ? () => handleDeletePhotos(set)
        : undefined;

    return (
      <Flex vertical gap="middle">
        {runs.length > 0 ? (
          <ViewSourcePicker
            setId={set.id}
            photosCount={photos.length}
            runs={runs}
            runId={selectedRun?.id ?? null}
            onChange={(runId) => open({ kind: 'set', set }, { runId, replace: true })}
            onDownload={(runId) => archive.download(set.id, runId)}
            downloading={archive.downloading}
            onDeleteRun={(runId) => handleDeleteRun(set, runId)}
          />
        ) : null}
        {runLoading ? (
          <Loading />
        ) : (
          <div>
            {shownPhotos.length > 0 ? (
              <SelectionBar
                total={shownPhotos.length}
                selectedCount={selection.selected.length}
                onSelectAll={selection.selectAll}
                onClear={selection.clear}
                onDownload={
                  selectedRun
                    ? () =>
                        archive.download(
                          set.id,
                          selectedRun.id,
                          selection.selected.map((photo) => ({
                            id: photo.id,
                            name: photo.name,
                            path: pathOf(photo),
                          })),
                        )
                    : undefined
                }
                downloading={archive.downloading}
                diskUpload={
                  selectedRun
                    ? {
                        setId: set.id,
                        runId: selectedRun.id,
                        fileIds: selection.selected.map(({ id }) => id),
                      }
                    : undefined
                }
                onDelete={deleteSelected}
              />
            ) : null}
            <PhotoGrid
              key={viewScope}
              photos={shownPhotos}
              pathOf={pathOf}
              loadFile={getFileBlob}
              selection={selection}
            />
          </div>
        )}
      </Flex>
    );
  };

  const renderContent = () => {
    if (!photoSets.ready) return <Loading />;
    if (folder.kind === 'set') return renderSet(folder.set);

    // папки открываются в дереве слева — здесь только фото открытого набора
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          childrenOf(folder, categories, sets).length === 0 ? 'Пусто' : 'Откройте папку слева'
        }
      />
    );
  };

  const breadcrumbItems = [...ancestorsOf(folder, categories), folder].map((item, index, all) => ({
    key: folderKey(item),
    title:
      index === all.length - 1 ? (
        folderTitle(item)
      ) : (
        <Link to={folderHref(item)}>{folderTitle(item)}</Link>
      ),
  }));

  return (
    <>
      <Typography.Title level={2}>Библиотека</Typography.Title>

      {activePicks.length > 0 ? (
        <Card
          size="small"
          role="region"
          aria-label="Подборка для генерации"
          style={{ marginBottom: 24 }}
        >
          <Flex align="center" justify="space-between" gap="small" wrap>
            <Flex vertical gap="small" role="status">
              {pickedBySection.map(({ section, photos, categories }) => (
                <Flex key={section} align="center" gap="small" wrap>
                  <Typography.Text strong>{GALLERY_SECTION_TITLES[section]}</Typography.Text>
                  <Typography.Text>Выбрано фото: {photos.length}</Typography.Text>
                  {categories.map(({ id, name, count }) => (
                    <Tag key={id} color="blue">
                      {name}: {count} фото
                    </Tag>
                  ))}
                  {activePicks.length > 1 ? (
                    <Button size="small" onClick={() => gallerySelection.clearSection(section)}>
                      Очистить раздел
                    </Button>
                  ) : null}
                </Flex>
              ))}
            </Flex>
            <Flex gap="small" wrap>
              <Button onClick={gallerySelection.clearAll}>Очистить подборку</Button>
              <Button
                type="primary"
                icon={<SendOutlined aria-hidden />}
                disabled={overMixedLimit || picked.length === 0}
                onClick={() => {
                  const active = activePicks[0];
                  if (active) setDialog({ kind: 'send', photos: picked, section: active.section });
                }}
              >
                Отправить в генерацию
              </Button>
            </Flex>
          </Flex>
          {activePicks.length > 1 ? (
            <Typography.Text type="warning">
              Нельзя смешивать фото из разных разделов. Очистите один из разделов.
            </Typography.Text>
          ) : null}
          {overMixedLimit ? (
            <Typography.Text type="danger">
              В подборку из разных папок можно отправить до {MIXED_SOURCE_MAX_PHOTOS} фото за раз
            </Typography.Text>
          ) : null}
        </Card>
      ) : null}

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
        <Col xs={24} lg={8} xxl={6}>
          {/* дерево не уезжает, пока листают длинную сетку фото */}
          <Card size="small" styles={TREE_CARD_STYLES} style={{ position: 'sticky', top: 24 }}>
            <FolderTree categories={categories} sets={sets} selected={folder} onSelect={open} />
          </Card>
        </Col>

        <Col xs={24} lg={16} xxl={18}>
          <Card
            title={<Breadcrumb items={breadcrumbItems} />}
            extra={renderActions()}
            role="region"
            aria-label="Папка"
          >
            <Flex vertical gap="large">
              {upload.progress ? (
                <UploadProgress progress={upload.progress} onCancel={upload.cancel} />
              ) : null}
              {upload.report ? (
                <UploadReport report={upload.report} onClose={upload.dismissReport} />
              ) : null}
              {renderContent()}
            </Flex>
          </Card>
        </Col>
      </Row>

      <NameModal
        formId="new-category"
        title="Новая подкатегория"
        label="Название"
        okText="Создать"
        open={dialog?.kind === 'newCategory'}
        onClose={closeDialog}
        onSubmit={handleCreateCategory}
      />
      {dialog?.kind === 'renameCategory' ? (
        <NameModal
          formId="rename-category"
          title="Переименовать"
          label="Название"
          open
          initialName={dialog.category.name}
          onClose={closeDialog}
          onSubmit={(name) => handleRenameCategory(dialog.category, name)}
        />
      ) : null}
      {dialog?.kind === 'renameSet' ? (
        <NameModal
          formId="rename-set"
          title="Переименовать"
          label={dialog.set.section === 'product' ? 'Наименование артикула' : 'Название'}
          open
          initialName={dialog.set.name}
          onClose={closeDialog}
          onSubmit={(name) => handleRenameSet(dialog.set, name)}
        />
      ) : null}
      {dialog?.kind === 'upload' ? (
        <UploadSetModal
          open
          kind={dialog.location.section === 'product' ? 'article' : 'folder'}
          path={[...ancestorsOf(dialog.folder, categories), dialog.folder]
            .filter(({ kind }) => kind !== 'root')
            .map(folderTitle)}
          freeBytes={freeBytes}
          onClose={closeDialog}
          onSubmit={(name, files) => handleUpload(dialog.folder, dialog.location, name, files)}
        />
      ) : null}
      {dialog?.kind === 'send' ? (
        <SendToGenerationModal
          open
          photos={dialog.photos}
          section={dialog.section}
          onClose={closeDialog}
        />
      ) : null}
    </>
  );
};
