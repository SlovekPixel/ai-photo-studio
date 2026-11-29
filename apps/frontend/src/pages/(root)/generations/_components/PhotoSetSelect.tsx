import { Flex, Select, Typography } from 'antd';
import { GALLERY_SECTION_TITLES, GALLERY_SECTIONS } from 'constants/gallery';
import { useMemo } from 'react';
import type { PhotoSetType } from 'types/gallery';
import { formatBytes } from '~/helpers/formatBytes';
import { Link } from '~/router/router';

interface PhotoSetSelectProps {
  /** id от Form.Item: подпись поля ведёт на поле. */
  id?: string;
  value?: string;
  onChange?: (setId: string | undefined) => void;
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
    Наборов пока нет — <Link to="/gallery">галерея</Link>
  </Typography.Text>
);

/** Набор галереи для формы: по разделам, путь от подкатегории, поиск по нему. */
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
      GALLERY_SECTIONS.map((section) => ({
        label: GALLERY_SECTION_TITLES[section],
        title: GALLERY_SECTION_TITLES[section],
        options: sets
          .filter((set) => set.section === section)
          .map(({ id: setId, path, photosCount, totalBytes }): SetOptionType => ({
            value: setId,
            label: path.slice(1).join(' / '),
            description: `${photosCount} фото · ${formatBytes(totalBytes)}`,
          })),
      })).filter((group) => group.options.length > 0),
    [sets],
  );

  return (
    <Select<string>
      id={id}
      value={value}
      onChange={onChange}
      options={options}
      loading={loading}
      disabled={disabled}
      allowClear
      placeholder="Выберите набор"
      showSearch={{ optionFilterProp: 'label' }}
      notFoundContent={NOT_FOUND}
      optionRender={({ data }) => {
        // группы рисует сам Select — сюда приходят только наборы
        const option = data as SetOptionType;

        return (
          <Flex vertical>
            <Typography.Text>{option.label}</Typography.Text>
            <Typography.Text type="secondary">{option.description}</Typography.Text>
          </Flex>
        );
      }}
    />
  );
};
