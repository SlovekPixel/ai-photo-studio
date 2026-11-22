import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import DownloadOutlined from '@ant-design/icons/es/icons/DownloadOutlined';
import { Button, Popconfirm, Space, Table, type TableColumnsType, theme } from 'antd';
import dayjs from 'dayjs';
import type { LogoRunType } from 'types/logo-overlay';
import { formatBytes } from '~/helpers/formatBytes';
import { DATE_TIME_FORMAT } from '../_constants';

interface LogoRunsTableProps {
  runs: LogoRunType[];
  loading: boolean;
  selectedId: string | null;
  /** Администратор видит запуски всех — с автором. */
  showOwner: boolean;
  /** Идёт обработка в этот запуск — удалить его нельзя. */
  busyId: string | null;
  /** Чей архив сейчас готовится к скачиванию. */
  downloadingId: string | null;
  onSelect: (run: LogoRunType) => void;
  onDownload: (run: LogoRunType) => void;
  onDelete: (run: LogoRunType) => Promise<void>;
}

/** «Архивы»: строка открывает фото запуска; архив хранится, пока его не удалят. */
export const LogoRunsTable = ({
  runs,
  loading,
  selectedId,
  showOwner,
  busyId,
  downloadingId,
  onSelect,
  onDownload,
  onDelete,
}: LogoRunsTableProps) => {
  const { token } = theme.useToken();

  const columns: TableColumnsType<LogoRunType> = [
    { title: 'Архив', dataIndex: 'name' },
    ...(showOwner ? [{ title: 'Кто запустил', dataIndex: 'ownerLogin' }] : []),
    {
      title: 'Создан',
      dataIndex: 'createdAt',
      render: (createdAt: string) => dayjs(createdAt).format(DATE_TIME_FORMAT),
    },
    { title: 'Фото', dataIndex: 'filesCount', align: 'right' },
    {
      title: 'Размер',
      dataIndex: 'totalBytes',
      align: 'right',
      render: (bytes: number) => formatBytes(bytes),
    },
    {
      key: 'actions',
      align: 'right',
      render: (_, run) => (
        // клики по кнопкам не открывают запуск
        <Space onClick={(event) => event.stopPropagation()}>
          <Button
            size="small"
            icon={<DownloadOutlined />}
            disabled={run.filesCount === 0}
            loading={run.id === downloadingId}
            onClick={() => onDownload(run)}
          >
            Скачать архив
          </Button>
          <Popconfirm
            title={`Удалить архив «${run.name}»?`}
            okText="Удалить"
            cancelText="Отмена"
            okButtonProps={{ danger: true }}
            // текст ошибки уже показан глобальным toast из apiInstance
            onConfirm={() => onDelete(run).catch(() => undefined)}
          >
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              disabled={run.id === busyId}
              aria-label={`Удалить архив «${run.name}»`}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Table<LogoRunType>
      rowKey="id"
      size="small"
      loading={loading}
      dataSource={runs}
      columns={columns}
      scroll={{ x: 'max-content' }}
      pagination={runs.length > 10 ? { pageSize: 10, showSizeChanger: false } : false}
      locale={{ emptyText: 'Архивов пока нет' }}
      onRow={(run) => ({
        style: {
          cursor: 'pointer',
          background: run.id === selectedId ? token.controlItemBgActive : undefined,
        },
        onClick: () => onSelect(run),
      })}
    />
  );
};
