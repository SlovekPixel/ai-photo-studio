import { Flex, Form, Typography } from 'antd';
import type { PhotoSetType } from 'types/gallery';
import { photoSetRules } from '../_constants';
import { PICKED_PHOTOS_FIELDS } from '../_helpers/draftValues';
import { PhotoSetSelect } from './PhotoSetSelect';
import { PickedPhotosField } from './PickedPhotosField';

interface GenerationPhotoSetFieldProps {
  name: keyof typeof PICKED_PHOTOS_FIELDS;
  label: string;
  requiredMessage: string;
  sets: PhotoSetType[];
  loading: boolean;
  destination: boolean;
  sectionTitle?: string;
}

export const GenerationPhotoSetField = ({
  name,
  label,
  requiredMessage,
  sets,
  loading,
  destination,
  sectionTitle,
}: GenerationPhotoSetFieldProps) => {
  const fields = PICKED_PHOTOS_FIELDS[name];
  const mixedIds = Form.useWatch<string[] | undefined>(fields.mixed, { preserve: true });
  const mixed = Boolean(mixedIds?.length);
  const hidePicker = mixed && !destination;
  const picked = <PickedPhotosField name={mixed ? fields.mixed : fields.scoped} mixed={mixed} />;

  return (
    <>
      <Form.Item
        name={name}
        hidden={hidePicker}
        label={mixed && destination && name === 'setId' ? 'Набор для результатов' : label}
        rules={[
          ...photoSetRules(
            mixed && destination ? 'Выберите набор для результатов' : requiredMessage,
          ),
          ...(sectionTitle
            ? [
                {
                  validator: async (_rule: unknown, value: string | undefined) => {
                    if (value && !sets.some(({ id }) => id === value))
                      throw new Error(`Выберите набор из раздела «${sectionTitle}»`);
                  },
                },
              ]
            : []),
        ]}
        extra={
          hidePicker ? null : (
            <Flex vertical align="start">
              {sectionTitle ? (
                <Typography.Text type="secondary">{sectionTitle}</Typography.Text>
              ) : null}
              {picked}
              {mixed && destination && name !== 'setId' ? (
                <Typography.Text type="secondary">
                  Результаты сохранятся в выбранный набор
                </Typography.Text>
              ) : null}
            </Flex>
          )
        }
      >
        <PhotoSetSelect sets={sets} loading={loading} />
      </Form.Item>
      {hidePicker ? <Form.Item label={label}>{picked}</Form.Item> : null}
    </>
  );
};
