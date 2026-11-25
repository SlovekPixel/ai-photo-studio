import EditOutlined from '@ant-design/icons/es/icons/EditOutlined';
import { useRequest } from 'ahooks';
import { Alert, Button, Card, Flex, Form, Input, Popconfirm } from 'antd';
import { INTEGRATION_TITLES } from 'constants/settings';
import dayjs from 'dayjs';
import { useState } from 'react';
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
 * Показывает состояние интеграции и открывает форму для ввода нового ключа.
 */
export const IntegrationKeyCard = ({ integration, onSave, onDelete }: IntegrationKeyCardProps) => {
  const [form] = Form.useForm<FormValuesType>();
  const [editing, setEditing] = useState(false);
  const { name, configured, updatedAt, updatedBy } = integration;
  const title = INTEGRATION_TITLES[name];
  const formId = `integration-${name}`;

  const save = useRequest(({ value }: FormValuesType) => onSave(value.trim()), {
    manual: true,
    // сохранённый ключ в поле не остаётся: на сайте его видно только при вводе
    onSuccess: () => {
      form.resetFields();
      setEditing(false);
    },
    // текст ошибки (ключ не принят, сервис не ответил) уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });
  const remove = useRequest(onDelete, { manual: true, onError: () => undefined });
  const showForm = !configured || editing;
  const busy = save.loading || remove.loading;

  const stopEditing = () => {
    form.resetFields();
    setEditing(false);
  };

  return (
    <Card title={INTEGRATION_SERVICES[name]} role="region" aria-label={INTEGRATION_SERVICES[name]}>
      <Flex vertical gap="middle" align="stretch">
        <Alert
          showIcon
          type={configured ? 'success' : 'warning'}
          title={`${title} ${configured ? 'задан' : 'не задан'}`}
          description={
            updatedAt
              ? `${configured ? 'Задан' : 'Удалён'} ${dayjs(updatedAt).format(DATE_TIME_FORMAT)}, ${updatedBy}`
              : undefined
          }
        />
        <Form<FormValuesType>
          form={form}
          id={formId}
          name={formId}
          layout="vertical"
          requiredMark={false}
          disabled={busy}
          onFinish={save.run}
        >
          {showForm ? (
            <Form.Item
              name="value"
              label={title}
              rules={KEY_RULES}
              preserve={false}
              tooltip={{
                title: <IntegrationHelp name={name} />,
                styles: { root: { maxWidth: 420 } },
              }}
            >
              <Input.Password
                autoComplete="off"
                placeholder={configured ? 'Введите новый ключ или токен' : undefined}
              />
            </Form.Item>
          ) : null}
          <Flex gap="small" wrap>
            {showForm ? (
              <Button type="primary" htmlType="submit" loading={save.loading}>
                Сохранить
              </Button>
            ) : (
              <Button icon={<EditOutlined aria-hidden />} onClick={() => setEditing(true)}>
                Отредактировать
              </Button>
            )}
            {configured && editing ? <Button onClick={stopEditing}>Отмена</Button> : null}
            {configured && !editing ? (
              <Popconfirm
                title={`Удалить ${title.toLowerCase()}?`}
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
      </Flex>
    </Card>
  );
};
