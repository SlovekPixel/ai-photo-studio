import { Flex, Select, Typography } from 'antd';
import { useMemo } from 'react';
import type { PhotoSetType } from 'types/gallery';
import { formatBytes } from '~/helpers/formatBytes';
import { Link } from '~/router/router';

interface PhotoSetSelectProps {
  /** id от Form.Item: подпись поля ведёт на поле. */
  id?: string;
  value?: string;
  onChange?: (setId: string) => void;
  sets: PhotoSetType[];
  loading: boolean;
  disabled?: boolean;
}

interface SetOptionType {
  value: string;
  label: string;
  description: string;
}

const NOT_FOUND = (
  <Typography.Text type="secondary">
    Наборов пока нет — загрузите папку в <Link to="/gallery">«Галерее»</Link>
  </Typography.Text>
);

/** Набор галереи для формы: поиск по названию, рядом — сколько в нём фото. */
export const PhotoSetSelect = ({
  id,
  value,
  onChange,
  sets,
  loading,
  disabled,
}: PhotoSetSelectProps) => {
  const options = useMemo(
    () =>
      sets.map(({ id: setId, name, photosCount, totalBytes }): SetOptionType => ({
        value: setId,
        label: name,
        description: `${photosCount} фото · ${formatBytes(totalBytes)}`,
      })),
    [sets],
  );

  return (
    <Select<string, SetOptionType>
      id={id}
      value={value}
      onChange={onChange}
      options={options}
      loading={loading}
      disabled={disabled}
      placeholder="Выберите набор из галереи"
      showSearch={{ optionFilterProp: 'label' }}
      notFoundContent={NOT_FOUND}
      optionRender={({ data }) => (
        <Flex vertical>
          <Typography.Text>{data.label}</Typography.Text>
          <Typography.Text type="secondary">{data.description}</Typography.Text>
        </Flex>
      )}
    />
  );
};
