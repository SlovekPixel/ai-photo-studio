import { useRequest } from 'ahooks';
import { App, Button, Card, Form, Input } from 'antd';
import type { ChangeAdminPasswordType } from 'types/settings';
import { ADMIN_PASSWORD_HINT, changeAdminPasswordSchema } from 'types/settings/schemas';
import { useAuthStore } from '~/pages/(auth)/_store';
import { changeAdminPassword } from '../_api';

export const AdminPasswordCard = () => {
  const [form] = Form.useForm<ChangeAdminPasswordType>();
  const { message } = App.useApp();
  const save = useRequest(changeAdminPassword, {
    manual: true,
    onSuccess: () => {
      form.resetFields();
      void message.success('Пароль изменён. Войдите с новым паролем');
      useAuthStore.getState().clearAuth();
    },
    onError: () => undefined,
  });

  const submit = (values: ChangeAdminPasswordType) => {
    const checked = changeAdminPasswordSchema.safeParse(values);
    if (!checked.success) {
      form.setFields(
        checked.error.issues.map(({ path, message }) => ({
          name: path[0] as keyof ChangeAdminPasswordType,
          errors: [message],
        })),
      );
      return;
    }
    save.run(checked.data);
  };

  return (
    <Card title="Пароль администратора" role="region" aria-label="Пароль администратора">
      <Form<ChangeAdminPasswordType>
        form={form}
        name="admin-password"
        layout="vertical"
        requiredMark={false}
        disabled={save.loading}
        onFinish={submit}
      >
        <Form.Item
          name="currentPassword"
          label="Текущий пароль"
          rules={[{ required: true, message: 'Введите текущий пароль' }]}
        >
          <Input.Password autoComplete="current-password" maxLength={128} />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label="Новый пароль"
          extra={ADMIN_PASSWORD_HINT}
          rules={[{ required: true, message: 'Введите новый пароль' }]}
        >
          <Input.Password autoComplete="new-password" maxLength={128} />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label="Повторите новый пароль"
          rules={[{ required: true, message: 'Повторите новый пароль' }]}
        >
          <Input.Password autoComplete="new-password" maxLength={128} />
        </Form.Item>
        <Button type="primary" htmlType="submit" loading={save.loading}>
          Сменить пароль
        </Button>
      </Form>
    </Card>
  );
};
