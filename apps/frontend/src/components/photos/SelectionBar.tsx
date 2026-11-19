import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import DownloadOutlined from '@ant-design/icons/es/icons/DownloadOutlined';
import SendOutlined from '@ant-design/icons/es/icons/SendOutlined';
import { Button, Checkbox, Flex, Popconfirm, theme, Typography } from 'antd';
import styled from 'styled-components';

interface SelectionBarProps {
  total: number;
  selectedCount: number;
  onSelectAll: () => void;
  onClear: () => void;
  /** Нет — в генерацию отсюда не отправить (результаты генерации). */
  onSend?: () => void;
  /** Скачать выбранные одним архивом; нет — скачивать нечего. */
  onDownload?: () => void;
  downloading?: boolean;
  /** Нет — удалять нельзя. Ошибка — исключением: выбор остаётся. */
  onDelete?: () => Promise<void>;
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
  onSend,
  onDownload,
  downloading = false,
  onDelete,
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
        {onSend ? (
          <Button type="primary" icon={<SendOutlined />} disabled={nothing} onClick={onSend}>
            Отправить в генерацию
          </Button>
        ) : null}
        {onDownload ? (
          <Button
            icon={<DownloadOutlined />}
            disabled={nothing}
            loading={downloading}
            onClick={onDownload}
          >
            Скачать
          </Button>
        ) : null}
        {onDelete ? (
          <Popconfirm
            title={`Удалить ${selectedCount} фото?`}
            okText="Удалить"
            cancelText="Отмена"
            okButtonProps={{ danger: true }}
            disabled={nothing}
            // текст ошибки уже показан глобальным toast из apiInstance
            onConfirm={() => onDelete().catch(() => undefined)}
          >
            <Button danger icon={<DeleteOutlined />} disabled={nothing}>
              Удалить
            </Button>
          </Popconfirm>
        ) : null}
      </Flex>
    </Bar>
  );
};
