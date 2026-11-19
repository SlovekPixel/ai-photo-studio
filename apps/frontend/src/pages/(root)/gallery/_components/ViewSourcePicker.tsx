import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import DownloadOutlined from '@ant-design/icons/es/icons/DownloadOutlined';
import { useRequest } from 'ahooks';
import { Button, Flex, Popconfirm, Segmented, Select, Tooltip, Typography } from 'antd';
import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import dayjs from 'dayjs';
import { useMemo } from 'react';
import type { ResultRunType } from 'types/gallery';
import { DiskUploadButton } from '~/components/yandex-disk/DiskUploadButton';
import { formatBytes } from '~/helpers/formatBytes';
import { diskFolderOf } from '../_helpers/diskFolder';

interface ViewSourcePickerProps {
  setId: string;
  setName: string;
  photosCount: number;
  /** Генерации набора с результатами, новые первыми. */
  runs: ResultRunType[];
  /** null — листаем фото набора. */
  runId: string | null;
  onChange: (runId: string | null) => void;
  /** Скачать результаты выбранной генерации одним ZIP. */
  onDownload: (runId: string) => void;
  downloading: boolean;
  /** Удалить генерацию целиком — её автору и администратору (canDelete). */
  onDeleteRun: (runId: string) => Promise<void>;
}

interface RunOptionType {
  value: string;
  label: string;
  description: string;
}

const RUN_DATE_FORMAT = 'DD.MM.YYYY HH:mm';
const RUN_SELECT_STYLE = { flex: 1, minWidth: 240 };

/**
 * Что листать: фото набора или результаты одной из его генераций (results/<папка генерации>).
 * Результаты генерации целиком — скачать одним ZIP или выгрузить на Яндекс Диск.
 */
export const ViewSourcePicker = ({
  setId,
  setName,
  photosCount,
  runs,
  runId,
  onChange,
  onDownload,
  downloading,
  onDeleteRun,
}: ViewSourcePickerProps) => {
  const options = useMemo(
    () =>
      runs.map((run): RunOptionType => ({
        value: run.id,
        // генерацию узнают по её названию; у старых, без названия, — по сценарию
        label: `${run.name ?? GENERATION_WORKFLOW_TITLES[run.workflow]} · ${dayjs(run.createdAt).format(RUN_DATE_FORMAT)}`,
        description: `${run.filesCount} шт. · ${formatBytes(run.totalBytes)} · ${run.ownerLogin} · results/${run.folder}`,
      })),
    [runs],
  );
  const selectedRun = runs.find(({ id }) => id === runId);
  const { run: removeRun, loading: removing } = useRequest(onDeleteRun, {
    manual: true,
    // текст ошибки (генерация ещё идёт) уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  return (
    <Flex wrap gap="small" align="center">
      <Segmented<'photos' | 'results'>
        value={runId ? 'results' : 'photos'}
        options={[
          { label: `Фото (${photosCount})`, value: 'photos' },
          { label: `Результаты (${runs.length})`, value: 'results', disabled: runs.length === 0 },
        ]}
        onChange={(value) => onChange(value === 'photos' ? null : runs[0]!.id)}
      />
      {runId ? (
        <Select<string, RunOptionType>
          aria-label="Генерация"
          style={RUN_SELECT_STYLE}
          value={runId}
          options={options}
          optionRender={({ data }) => (
            <Flex vertical>
              <Typography.Text>{data.label}</Typography.Text>
              <Typography.Text type="secondary">{data.description}</Typography.Text>
            </Flex>
          )}
          onChange={onChange}
        />
      ) : null}
      {selectedRun ? (
        <Tooltip
          title={`Все результаты одним архивом: ${selectedRun.filesCount} шт., ${formatBytes(selectedRun.totalBytes)}`}
        >
          <Button
            icon={<DownloadOutlined />}
            loading={downloading}
            onClick={() => onDownload(selectedRun.id)}
          >
            Скачать ZIP
          </Button>
        </Tooltip>
      ) : null}
      {selectedRun ? (
        <DiskUploadButton
          setId={setId}
          runId={selectedRun.id}
          count={selectedRun.filesCount}
          defaultFolder={diskFolderOf(selectedRun, setName)}
          tooltip={`Все результаты генерации: ${selectedRun.filesCount} шт.`}
        />
      ) : null}
      {selectedRun?.canDelete ? (
        <Popconfirm
          title="Удалить генерацию целиком?"
          description="Удалятся её результаты в наборе, изображения формы и запись в истории генераций"
          okText="Удалить"
          okButtonProps={{ danger: true }}
          onConfirm={() => removeRun(selectedRun.id)}
        >
          <Button danger icon={<DeleteOutlined />} loading={removing}>
            Удалить генерацию
          </Button>
        </Popconfirm>
      ) : null}
    </Flex>
  );
};
