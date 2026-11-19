import { useRequest } from 'ahooks';
import { Button, Card, Flex, Form, Input, Popconfirm, Tag } from 'antd';
import { INTEGRATION_TITLES } from 'constants/settings';
import dayjs from 'dayjs';
import type { IntegrationType } from 'types/settings';
import {
  DATE_TIME_FORMAT,
  INTEGRATION_DELETE_WARNINGS,
  INTEGRATION_SERVICES,
  KEY_RULES,
} from '../_constants';
import { IntegrationHelp } from './IntegrationHelp';

interface IntegrationKeyCardProps {
  integration: IntegrationType;
  /** Ошибка (сервис не принял ключ) — исключением: введённое остаётся в поле. */
  onSave: (value: string) => Promise<void>;
  onDelete: () => Promise<void>;
}

interface FormValuesType {
  value: string;
}

/**
 * Ключ одного сервиса: задан ли, когда и кем изменён; задать, заменить или удалить. Сам ключ на сайт
 * не приходит — поле всегда пустое, сохранённое не показывается даже звёздочками.
 */
export const IntegrationKeyCard = ({ integration, onSave, onDelete }: IntegrationKeyCardProps) => {
  const [form] = Form.useForm<FormValuesType>();
  const { name, configured, updatedAt, updatedBy } = integration;
  const title = INTEGRATION_TITLES[name];
  const formId = `integration-${name}`;

  const save = useRequest(async ({ value }: FormValuesType) => onSave(value.trim()), {
    manual: true,
    // сохранённый ключ в поле не остаётся: на сайте его видно только при вводе
    onSuccess: () => form.resetFields(),
    // текст ошибки (ключ не принят, сервис не ответил) уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });
  const remove = useRequest(onDelete, { manual: true, onError: () => undefined });

  return (
    <Card
      title={INTEGRATION_SERVICES[name]}
      extra={
        <Tag color={configured ? 'success' : 'default'}>{configured ? 'Задан' : 'Не задан'}</Tag>
      }
      role="region"
      aria-label={INTEGRATION_SERVICES[name]}
    >
      <Form<FormValuesType>
        form={form}
        id={formId}
        name={formId}
        layout="vertical"
        requiredMark={false}
        disabled={save.loading || remove.loading}
        onFinish={save.run}
      >
        <Form.Item
          name="value"
          label={title}
          rules={KEY_RULES}
          tooltip={{
            title: <IntegrationHelp name={name} />,
            styles: { root: { maxWidth: 420 } },
          }}
          extra={
            updatedAt
              ? `${configured ? 'Задан' : 'Удалён'} ${dayjs(updatedAt).format(DATE_TIME_FORMAT)}, ${updatedBy}`
              : null
          }
        >
          <Input.Password
            autoComplete="off"
            placeholder={configured ? 'Новый — заменит текущий' : undefined}
          />
        </Form.Item>
        <Flex gap="small">
          <Button type="primary" htmlType="submit" loading={save.loading}>
            {configured ? 'Заменить' : 'Сохранить'}
          </Button>
          {configured ? (
            <Popconfirm
              title={`Удалить: ${title.toLowerCase()}?`}
              description={INTEGRATION_DELETE_WARNINGS[name]}
              okText="Удалить"
              cancelText="Отмена"
              okButtonProps={{ danger: true }}
              onConfirm={() => remove.runAsync().catch(() => undefined)}
            >
              <Button danger loading={remove.loading}>
                Удалить
              </Button>
            </Popconfirm>
          ) : null}
        </Flex>
      </Form>
    </Card>
  );
};
