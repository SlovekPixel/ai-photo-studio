import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import DownloadOutlined from '@ant-design/icons/es/icons/DownloadOutlined';
import SendOutlined from '@ant-design/icons/es/icons/SendOutlined';
import { Button, Checkbox, Flex, Popconfirm, theme, Typography } from 'antd';
import type { ReactNode } from 'react';
import styled from 'styled-components';
import { DiskUploadButton } from '~/components/yandex-disk/DiskUploadButton';

/** Что выгрузить на Яндекс Диск: выбранные результаты генерации и с какой папки начать. */
export interface SelectionDiskUploadType {
  setId: string;
  runId: string;
  fileIds: string[];
  defaultFolder: string;
}

interface SelectionBarProps {
  total: number;
  selectedCount: number;
  onSelectAll: () => void;
  onClear: () => void;
  /** Свои действия с выбранными — перед общими. */
  actions?: ReactNode;
  /** Нет — в генерацию отсюда не отправить (результаты генерации). */
  onSend?: () => void;
  /** Скачать выбранные одним архивом; нет — скачивать нечего. */
  onDownload?: () => void;
  /** Среди выбранных нечего скачать — например, одни задачи без результата. */
  downloadDisabled?: boolean;
  downloading?: boolean;
  /** Выгрузить выбранные на Яндекс Диск — рядом со «Скачать»; нет — выгружать нечего. */
  diskUpload?: SelectionDiskUploadType;
  /** Нет — удалять нельзя. Ошибка — исключением: выбор остаётся. */
  onDelete?: () => Promise<void>;
  /** Сколько из выбранного удалится; по умолчанию — всё выбранное. */
  deleteCount?: number;
}

// при прокрутке длинной сетки панель остаётся сверху
const Bar = styled(Flex)`
  position: sticky;
  top: 0;
  z-index: 3;
  padding: 8px 0;
`;

/** Над сеткой фото: выбрать все и что сделать с выбранными. */
export const SelectionBar = ({
  total,
  selectedCount,
  onSelectAll,
  onClear,
  actions,
  onSend,
  onDownload,
  downloadDisabled = false,
  downloading = false,
  diskUpload,
  onDelete,
  deleteCount = selectedCount,
}: SelectionBarProps) => {
  const { token } = theme.useToken();
  const nothing = selectedCount === 0;

  return (
    <Bar
      wrap
      align="center"
      gap="small"
      role="toolbar"
      aria-label="Выбранные фото"
      style={{ background: token.colorBgContainer }}
    >
      <Checkbox
        checked={selectedCount > 0 && selectedCount === total}
        indeterminate={selectedCount > 0 && selectedCount < total}
        disabled={total === 0}
        onChange={(event) => (event.target.checked ? onSelectAll() : onClear())}
      >
        Выбрать все
      </Checkbox>
      {nothing ? null : (
        <Typography.Text type="secondary">Выбрано: {selectedCount}</Typography.Text>
      )}
      <Flex wrap gap="small" style={{ marginLeft: 'auto' }}>
        {actions}
        {onSend ? (
          <Button type="primary" icon={<SendOutlined />} disabled={nothing} onClick={onSend}>
            Отправить в генерацию
          </Button>
        ) : null}
        {onDownload ? (
          <Button
            icon={<DownloadOutlined />}
            disabled={nothing || downloadDisabled}
            loading={downloading}
            onClick={onDownload}
          >
            Скачать
          </Button>
        ) : null}
        {diskUpload ? (
          <DiskUploadButton
            setId={diskUpload.setId}
            runId={diskUpload.runId}
            fileIds={diskUpload.fileIds}
            count={diskUpload.fileIds.length}
            defaultFolder={diskUpload.defaultFolder}
            disabled={diskUpload.fileIds.length === 0}
          />
        ) : null}
        {onDelete ? (
          <Popconfirm
            title={`Удалить ${deleteCount} фото?`}
            okText="Удалить"
            cancelText="Отмена"
            okButtonProps={{ danger: true }}
            disabled={deleteCount === 0}
            // текст ошибки уже показан глобальным toast из apiInstance
            onConfirm={() => onDelete().catch(() => undefined)}
          >
            <Button danger icon={<DeleteOutlined />} disabled={deleteCount === 0}>
              Удалить
            </Button>
          </Popconfirm>
        ) : null}
      </Flex>
    </Bar>
  );
};
