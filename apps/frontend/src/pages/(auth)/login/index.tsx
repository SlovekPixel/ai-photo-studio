import LockOutlined from '@ant-design/icons/es/icons/LockOutlined';
import UserOutlined from '@ant-design/icons/es/icons/UserOutlined';
import { useRequest } from 'ahooks';
import { Button, Card, Form, Input, Typography } from 'antd';
import { useLocation } from 'react-router';
import type { LoginType } from 'types/auth';
import { FullscreenSpin } from '~/components/FullscreenSpin';
import { Navigate } from '~/router/router';
import { login } from '../_api';
import { useAuthStore } from '../_store';

/** Состояние перехода на /login: после регистрации по ссылке ник уже известен. */
export interface LoginLocationState {
  login?: string;
}

const LoginPage = () => {
  const status = useAuthStore((state) => state.status);
  const registeredLogin = (useLocation().state as LoginLocationState | null)?.login;

  // на главную уводит проверка ниже, как только статус станет authenticated
  const { loading, run } = useRequest(login, {
    manual: true,
    onSuccess: (session) => useAuthStore.getState().setSession(session),
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });

  if (status === 'unknown') return <FullscreenSpin />;
  // сразу после входа и при заходе на /login с живой сессией — на главную
  if (status === 'authenticated') return <Navigate to="/" replace />;

  return (
    <Card style={{ width: '100%', maxWidth: 380 }}>
      <Typography.Title level={3}>AI Photo Studio</Typography.Title>
      <Typography.Paragraph type="secondary">
        {registeredLogin ? 'Аккаунт создан — войдите с новым паролем' : 'Войдите, чтобы продолжить'}
      </Typography.Paragraph>

      <Form<LoginType>
        layout="vertical"
        requiredMark={false}
        initialValues={{ login: registeredLogin }}
        onFinish={run}
      >
        <Form.Item
          name="login"
          label="Логин"
          rules={[{ required: true, whitespace: true, message: 'Введите логин' }]}
        >
          <Input prefix={<UserOutlined />} autoComplete="username" autoFocus={!registeredLogin} />
        </Form.Item>

        <Form.Item
          name="password"
          label="Пароль"
          rules={[{ required: true, message: 'Введите пароль' }]}
        >
          <Input.Password
            prefix={<LockOutlined />}
            autoComplete="current-password"
            autoFocus={Boolean(registeredLogin)}
          />
        </Form.Item>

        <Button type="primary" htmlType="submit" loading={loading} block>
          Войти
        </Button>
      </Form>
    </Card>
  );
};

export default LoginPage;
