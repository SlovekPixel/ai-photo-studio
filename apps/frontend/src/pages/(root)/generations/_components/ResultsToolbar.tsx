import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import DownloadOutlined from '@ant-design/icons/es/icons/DownloadOutlined';
import { useRequest } from 'ahooks';
import { Button, Flex, Popconfirm, theme, Tooltip, Typography } from 'antd';
import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import styled from 'styled-components';
import { DiskUploadButton } from '~/components/yandex-disk/DiskUploadButton';
import type { DownloadablePhotoType } from '~/helpers/downloadSelectedPhotos';
import { jobTitleOf, toResultPath } from '../_helpers/jobResults';
import { type FeedTileType, promptOf, rerunBlockOf } from '../_helpers/resultsFeed';
import { RerunTasksButton } from './RerunTasksButton';

interface ResultsToolbarProps {
  selected: FeedTileType[];
  downloading: boolean;
  onClear: () => void;
  /** Перегенерировать выбранные задачи одной генерации с новым промптом. */
  onRerun: (tiles: FeedTileType[], prompt: string) => Promise<void>;
  onDownload: (photos: DownloadablePhotoType[]) => void;
  /** Удалить готовые результаты выбранных. Ошибка — исключением: выбор остаётся. */
  onDelete: (tiles: FeedTileType[]) => Promise<void>;
}

// при прокрутке длинной ленты панель остаётся сверху
const Bar = styled(Flex)`
  position: sticky;
  top: 0;
  z-index: 3;
  padding: 8px 0;
`;

/**
 * Что сделать с выбранными плитками ленты — из одной генерации или из разных. Скачать, удалить и выгрузить
 * можно только готовые результаты; перегенерировать — задачи одной закончившейся генерации, и упавшие тоже.
 */
export const ResultsToolbar = ({
  selected,
  downloading,
  onClear,
  onRerun,
  onDownload,
  onDelete,
}: ResultsToolbarProps) => {
  const { token } = theme.useToken();
  const withFiles = selected.filter(({ fileId }) => fileId !== null);
  const fileIds = withFiles.map(({ fileId }) => fileId!);
  const rerunBlock = rerunBlockOf(selected);
  const canDelete = withFiles.every(({ job }) => job.canManage);
  const jobIds = new Set(selected.map(({ job }) => job.id));
  // одна генерация — папка по её названию; несколько — по сценарию
  const defaultFolder =
    jobIds.size === 1
      ? jobTitleOf(selected[0]!.job)
      : GENERATION_WORKFLOW_TITLES[selected[0]!.job.workflow];

  const remove = useRequest(() => onDelete(withFiles), {
    manual: true,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  return (
    <Bar
      wrap
      align="center"
      gap="small"
      role="toolbar"
      aria-label="Выбранные результаты"
      style={{ background: token.colorBgContainer }}
    >
      <Typography.Text type="secondary">Выбрано: {selected.length}</Typography.Text>
      <RerunTasksButton
        label="Отправить на перегенерацию"
        count={selected.length}
        prompt={promptOf(selected[0]!)}
        disabled={rerunBlock !== null}
        disabledReason={rerunBlock}
        onRerun={(prompt) => onRerun(selected, prompt)}
      />
      <Button
        icon={<DownloadOutlined />}
        disabled={fileIds.length === 0}
        loading={downloading}
        onClick={() =>
          onDownload(
            withFiles.map(({ fileId, item, job }) => ({
              id: fileId!,
              name: item.result!.name,
              path: toResultPath(job, fileId!),
            })),
          )
        }
      >
        Скачать
      </Button>
      <Popconfirm
        title={`Удалить ${fileIds.length} фото?`}
        description="Задачи останутся в истории с пометкой «удалён»"
        okText="Удалить"
        cancelText="Отмена"
        okButtonProps={{ danger: true }}
        disabled={fileIds.length === 0 || !canDelete}
        onConfirm={() => remove.runAsync().catch(() => undefined)}
      >
        <Tooltip title={canDelete ? undefined : 'Удалять может автор генерации или администратор'}>
          <Button
            danger
            icon={<DeleteOutlined />}
            disabled={fileIds.length === 0 || !canDelete}
            loading={remove.loading}
          >
            Удалить
          </Button>
        </Tooltip>
      </Popconfirm>
      <DiskUploadButton
        label="Отправить на Яндекс Диск"
        fileIds={fileIds}
        count={fileIds.length}
        defaultFolder={defaultFolder}
        disabled={fileIds.length === 0}
      />
      <Button onClick={onClear}>Снять выбор</Button>
    </Bar>
  );
};
