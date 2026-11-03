import LinkOutlined from '@ant-design/icons/es/icons/LinkOutlined';
import UserOutlined from '@ant-design/icons/es/icons/UserOutlined';
import { useRequest } from 'ahooks';
import { Button, Form, Input } from 'antd';
import { USER_DESCRIPTION_MAX_LENGTH, USER_LOGIN_MAX_LENGTH } from 'constants/users';
import type { CreateInviteType } from 'types/users';
import { DESCRIPTION_RULES, LOGIN_RULES } from '../_constants';

interface InviteFormProps {
  /** Лимит пользователей исчерпан или уже действует ссылка. */
  disabled: boolean;
  onCreate: (payload: CreateInviteType) => Promise<void>;
}

// пробелы в нике недопустимы, а по краям — почти всегда случайность при вставке
const trimLogin = (value: string | undefined) => value?.trim();

export const InviteForm = ({ disabled, onCreate }: InviteFormProps) => {
  const [form] = Form.useForm<CreateInviteType>();

  const { run, loading } = useRequest(
    async (values: CreateInviteType) => {
      await onCreate(values);
      form.resetFields();
    },
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onError: () => undefined },
  );

  return (
    <Form<CreateInviteType>
      form={form}
      layout="vertical"
      requiredMark={false}
      disabled={disabled}
      onFinish={run}
    >
      <Form.Item
        name="login"
        label="Ник"
        rules={LOGIN_RULES}
        normalize={trimLogin}
        extra="Латиница, цифры, точка, дефис и подчёркивание"
      >
        <Input prefix={<UserOutlined />} maxLength={USER_LOGIN_MAX_LENGTH} autoComplete="off" />
      </Form.Item>

      <Form.Item name="description" label="Описание" rules={DESCRIPTION_RULES}>
        <Input.TextArea
          autoSize={{ minRows: 2, maxRows: 4 }}
          maxLength={USER_DESCRIPTION_MAX_LENGTH}
          showCount
          placeholder="Например: Мария, ретушёр"
        />
      </Form.Item>

      <Button type="primary" htmlType="submit" icon={<LinkOutlined />} loading={loading} block>
        Создать ссылку
      </Button>
    </Form>
  );
};
