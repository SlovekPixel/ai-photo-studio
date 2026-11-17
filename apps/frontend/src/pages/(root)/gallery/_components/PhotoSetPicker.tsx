import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import { useRequest } from 'ahooks';
import { Button, Flex, Popconfirm, Select, Typography } from 'antd';
import dayjs from 'dayjs';
import { type ReactNode, useMemo } from 'react';
import type { PhotoSetType } from 'types/gallery';
import { formatBytes } from '~/helpers/formatBytes';
import { DATE_FORMAT } from '../_constants';

interface PhotoSetPickerProps {
  sets: PhotoSetType[];
  loading: boolean;
  selected: PhotoSetType | null;
  onSelect: (id: string | null) => void;
  onRefresh: () => void;
  onDelete: (set: PhotoSetType) => Promise<void>;
  /** Что ещё может автор набора и администратор: добавить фото, переименовать — рядом с удалением. */
  manageActions?: ReactNode;
}

interface SetOptionType {
  value: string;
  label: string;
  description: string;
}

const describeSet = ({ photosCount, totalBytes, ownerLogin, runsCount }: PhotoSetType) =>
  `${photosCount} фото · ${formatBytes(totalBytes)} · ${ownerLogin}` +
  (runsCount > 0 ? ` · генераций: ${runsCount}` : '');

const SELECT_STYLE = { flex: 1, minWidth: 220 };

/** Выбор набора по названию (с поиском) и действия над ним — для автора и администратора. */
export const PhotoSetPicker = ({
  sets,
  loading,
  selected,
  onSelect,
  onRefresh,
  onDelete,
  manageActions,
}: PhotoSetPickerProps) => {
  const options = useMemo(
    () =>
      sets
        .toSorted((a, b) => a.name.localeCompare(b.name, 'ru'))
        .map((set): SetOptionType => ({
          value: set.id,
          label: set.name,
          description: describeSet(set),
        })),
    [sets],
  );

  const { run: remove, loading: removing } = useRequest(onDelete, {
    manual: true,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  return (
    <Flex vertical gap="small">
      <Flex wrap gap="small" align="center">
        <Select<string, SetOptionType>
          aria-label="Набор фото"
          placeholder="Выберите набор по названию"
          style={SELECT_STYLE}
          showSearch={{ optionFilterProp: 'label' }}
          allowClear
          loading={loading}
          value={selected?.id}
          options={options}
          optionRender={({ data }) => (
            <Flex vertical>
              <Typography.Text>{data.label}</Typography.Text>
              <Typography.Text type="secondary">{data.description}</Typography.Text>
            </Flex>
          )}
          notFoundContent="Наборов пока нет"
          onChange={(id?: string) => onSelect(id ?? null)}
        />
        <Button
          type="text"
          icon={<ReloadOutlined />}
          aria-label="Обновить список наборов"
          loading={loading}
          onClick={onRefresh}
        />
        {selected?.canManage ? manageActions : null}
        {selected?.canManage ? (
          <Popconfirm
            title={`Удалить набор «${selected.name}»?`}
            description="Фото удалятся с сервера безвозвратно"
            okText="Удалить"
            okButtonProps={{ danger: true }}
            onConfirm={() => remove(selected)}
          >
            <Button danger icon={<DeleteOutlined />} loading={removing}>
              Удалить набор
            </Button>
          </Popconfirm>
        ) : null}
      </Flex>

      {selected ? (
        <Typography.Text type="secondary">
          {describeSet(selected)} · {dayjs(selected.createdAt).format(DATE_FORMAT)}
        </Typography.Text>
      ) : null}
    </Flex>
  );
};
