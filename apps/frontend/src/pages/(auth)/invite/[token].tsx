import LockOutlined from '@ant-design/icons/es/icons/LockOutlined';
import UserOutlined from '@ant-design/icons/es/icons/UserOutlined';
import { useRequest } from 'ahooks';
import { App, Button, Card, Form, Input, Result, Spin, Typography, type FormRule } from 'antd';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from 'constants/users';
import { useState } from 'react';
import type { RegistrationType } from 'types/users';
import { TimeLeft } from '~/components/TimeLeft';
import { Link, useNavigate, useParams } from '~/router/router';
import type { LoginLocationState } from '../login';
import { checkInvite, register } from './_api';

type PasswordFormType = Omit<RegistrationType, 'token'>;

// те же правила, что у бэкенда (packages/constants)
const PASSWORD_RULES: FormRule[] = [
  { required: true, message: 'Введите пароль' },
  { min: PASSWORD_MIN_LENGTH, message: `Пароль — не короче ${PASSWORD_MIN_LENGTH} символов` },
  { max: PASSWORD_MAX_LENGTH, message: `Пароль — не длиннее ${PASSWORD_MAX_LENGTH} символов` },
];

const PASSWORD_CONFIRM_RULES: FormRule[] = [
  { required: true, message: 'Повторите пароль' },
  ({ getFieldValue }) => ({
    validator: async (_, value: string | undefined) => {
      if (value && value !== getFieldValue('password')) throw new Error('Пароли не совпадают');
    },
  }),
];

/** Регистрация по ссылке-приглашению: ник задал администратор, пароль придумывает пользователь. */
const InvitePage = () => {
  const { token } = useParams('/invite/:token');
  const navigate = useNavigate();
  const { message } = App.useApp();
  const [isExpired, setExpired] = useState(false);

  const {
    data: invite,
    error: checkError,
    refresh: recheck,
  } = useRequest(() => checkInvite(token), {
    refreshDeps: [token],
    // недействительную ссылку показывает Result ниже
    onError: () => undefined,
  });

  const { run: submit, loading: isSubmitting } = useRequest(
    (values: PasswordFormType) => register({ token, ...values }),
    {
      manual: true,
      onSuccess: ({ login }) => {
        void message.success(`Аккаунт ${login} создан`);
        const state: LoginLocationState = { login };
        navigate('/login', { replace: true, state });
      },
      // текст ошибки уже в toast; ссылка могла истечь или сгореть — перепроверяем её
      onError: () => recheck(),
    },
  );

  if (checkError || isExpired)
    return (
      <Result
        status="warning"
        title="Ссылка недействительна или устарела"
        subTitle="Ссылка действует 5 минут и только один раз. Попросите администратора прислать новую."
        extra={
          <Link to="/login">
            <Button type="primary">Ко входу</Button>
          </Link>
        }
      />
    );

  if (!invite) return <Spin size="large" />;

  return (
    <Card style={{ width: '100%', maxWidth: 400 }}>
      <Typography.Title level={3}>Регистрация</Typography.Title>
      <Typography.Paragraph type="secondary">
        Придумайте пароль — с ним вы будете входить. Ссылка действует ещё{' '}
        <TimeLeft deadline={invite.expiresAt} onEnd={() => setExpired(true)} />.
      </Typography.Paragraph>

      <Form<PasswordFormType> layout="vertical" requiredMark={false} onFinish={submit}>
        <Form.Item label="Ник" htmlFor="invite-login">
          {/* readOnly, а не disabled: менеджер паролей запомнит пароль вместе с ником */}
          <Input
            id="invite-login"
            prefix={<UserOutlined />}
            value={invite.login}
            readOnly
            variant="filled"
            autoComplete="username"
          />
        </Form.Item>

        <Form.Item name="password" label="Пароль" rules={PASSWORD_RULES} hasFeedback>
          <Input.Password prefix={<LockOutlined />} autoComplete="new-password" autoFocus />
        </Form.Item>

        <Form.Item
          name="passwordConfirm"
          label="Повторите пароль"
          dependencies={['password']}
          rules={PASSWORD_CONFIRM_RULES}
          hasFeedback
        >
          <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
        </Form.Item>

        <Button type="primary" htmlType="submit" loading={isSubmitting} block>
          Создать аккаунт
        </Button>
      </Form>
    </Card>
  );
};

export default InvitePage;
