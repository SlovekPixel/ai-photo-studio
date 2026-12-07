import EditOutlined from '@ant-design/icons/es/icons/EditOutlined';
import { useRequest } from 'ahooks';
import { Alert, App, Button, Card, Descriptions, Form, Input, Space, Spin, Typography } from 'antd';
import { useState } from 'react';
import type { S3SettingsType, SaveS3SettingsType } from 'types/settings';
import { saveS3SettingsSchema } from 'types/settings/schemas';
import { getS3Settings, saveS3Settings } from '../_api';

const title = 'Хранилище S3';

export const S3SettingsCard = () => {
  const { message } = App.useApp();
  const request = useRequest(getS3Settings, { onError: () => undefined });

  return (
    <Card title={title} role="region" aria-label={title}>
      {request.data ? (
        <S3SettingsForm
          settings={request.data}
          onSaved={(settings) => {
            request.mutate(settings);
            void message.success('Настройки S3 сохранены');
          }}
        />
      ) : request.error ? (
        <Button onClick={request.refresh}>Повторить загрузку настроек S3</Button>
      ) : (
        <Spin />
      )}
    </Card>
  );
};

const S3SettingsForm = ({
  settings,
  onSaved,
}: {
  settings: S3SettingsType;
  onSaved: (settings: S3SettingsType) => void;
}) => {
  const [form] = Form.useForm<SaveS3SettingsType>();
  const [editing, setEditing] = useState(false);
  const save = useRequest(saveS3Settings, {
    manual: true,
    onSuccess: (updated) => {
      form.resetFields();
      const { endpoint, region, bucket } = updated;
      form.setFieldsValue({ endpoint, region, bucket });
      setEditing(false);
      onSaved(updated);
    },
    onError: () => undefined,
  });

  const submit = (values: SaveS3SettingsType) => {
    const checked = saveS3SettingsSchema.safeParse(values);
    if (!checked.success) {
      form.setFields(
        checked.error.issues.map(({ path, message }) => ({
          name: path[0] as keyof SaveS3SettingsType,
          errors: [message],
        })),
      );
      return;
    }
    save.run(checked.data);
  };

  const showForm = editing || !settings.configured;
  return (
    <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
      <Alert
        showIcon
        type={settings.configured ? 'success' : 'warning'}
        title={settings.configured ? 'Хранилище S3 подключено' : 'Хранилище S3 не настроено'}
      />
      <Typography.Text>
        URL S3 API — адрес сервиса хранения, который выдал провайдер. Имя бакета, регион и ключи
        доступа указываются отдельно. Поддерживаются S3-совместимые сервисы с доступом по HTTPS.
      </Typography.Text>
      {showForm ? (
        <>
          <Typography.Text type="secondary">
            При смене бакета заранее перенесите файлы с теми же путями. Сайт проверит их наличие
            перед переключением.
          </Typography.Text>
          <Form<SaveS3SettingsType>
            form={form}
            name="s3-settings"
            layout="vertical"
            requiredMark={false}
            disabled={save.loading}
            initialValues={settings}
            onFinish={submit}
          >
            <Form.Item
              name="endpoint"
              label="URL S3 API"
              rules={[{ required: true, message: 'Введите URL S3 API' }]}
            >
              <Input placeholder="https://s3.example.com" />
            </Form.Item>
            <Form.Item
              name="region"
              label="Регион"
              rules={[{ required: true, message: 'Введите регион' }]}
            >
              <Input />
            </Form.Item>
            <Form.Item
              name="bucket"
              label="Имя бакета"
              rules={[{ required: true, message: 'Введите имя бакета' }]}
            >
              <Input />
            </Form.Item>
            <Form.Item
              name="accessKeyId"
              label="Access Key ID"
              rules={[{ required: true, message: 'Введите Access Key ID' }]}
            >
              <Input autoComplete="off" />
            </Form.Item>
            <Form.Item
              name="secretAccessKey"
              label="Secret Access Key"
              rules={[{ required: true, message: 'Введите Secret Access Key' }]}
            >
              <Input.Password autoComplete="off" />
            </Form.Item>
            <Space>
              <Button type="primary" htmlType="submit" loading={save.loading}>
                Проверить и сохранить
              </Button>
              {settings.configured ? (
                <Button
                  onClick={() => {
                    form.resetFields();
                    setEditing(false);
                  }}
                >
                  Отмена
                </Button>
              ) : null}
            </Space>
          </Form>
        </>
      ) : (
        <>
          <Descriptions
            size="small"
            column={1}
            items={[
              { key: 'endpoint', label: 'URL S3 API', children: settings.endpoint },
              { key: 'region', label: 'Регион', children: settings.region },
              { key: 'bucket', label: 'Бакет', children: settings.bucket },
            ]}
          />
          <Button icon={<EditOutlined aria-hidden />} onClick={() => setEditing(true)}>
            Отредактировать
          </Button>
        </>
      )}
    </Space>
  );
};
