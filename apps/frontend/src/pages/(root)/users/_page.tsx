import { Alert, Card, Col, Divider, Flex, Row, Tooltip, Typography } from 'antd';
import { MAX_ACTIVE_INVITES, MAX_USERS } from 'constants/users';
import { CreatedInvite } from './_components/CreatedInvite';
import { InviteForm } from './_components/InviteForm';
import { InvitesList } from './_components/InvitesList';
import { UsersTable } from './_components/UsersTable';
import { useInvites } from './_hooks/useInvites';
import { useUsers } from './_hooks/useUsers';

export const UsersPage = () => {
  const users = useUsers();
  const invites = useInvites();

  // как на бэкенде: администратор + учётные записи + неиспользованные ссылки;
  // администратор есть и в списке, но считается один раз — и пока список грузится
  const accounts = users.users.filter(({ isAdmin }) => !isAdmin);
  const occupied = 1 + accounts.length + invites.invites.length;
  const isFull = occupied >= MAX_USERS;
  // одновременно действует одна ссылка — защита от спама ссылками
  const activeInvite =
    invites.invites.length >= MAX_ACTIVE_INVITES ? invites.invites[0] : undefined;

  return (
    <>
      <Typography.Title level={2}>Пользователи</Typography.Title>
      <Typography.Paragraph type="secondary">
        Новый пользователь получает ссылку на 5 минут и сам задаёт по ней пароль. Одновременно
        действует одна ссылка.
      </Typography.Paragraph>

      <Row gutter={[24, 24]}>
        <Col xs={24} xl={16}>
          <Card
            title="Пользователи"
            extra={
              <Tooltip title="Считая администратора и неиспользованные ссылки">
                <Typography.Text type={isFull ? 'danger' : 'secondary'}>
                  Мест занято: {occupied} из {MAX_USERS}
                </Typography.Text>
              </Tooltip>
            }
          >
            <UsersTable
              users={users.users}
              loading={users.loading}
              onRefresh={users.refresh}
              onDisable={users.disable}
              onEnable={users.enable}
              onDelete={users.remove}
            />
          </Card>
        </Col>

        <Col xs={24} xl={8}>
          <Card title="Новый пользователь">
            <Flex vertical gap="middle">
              {isFull ? (
                <Alert
                  type="warning"
                  showIcon
                  title={`Достигнут лимит: ${MAX_USERS} пользователей, включая администратора`}
                  description="Удалите пользователя или отзовите неиспользованную ссылку"
                />
              ) : null}
              {/* только что созданную ссылку объясняет её карточка ниже */}
              {!isFull && activeInvite && !invites.created ? (
                <Alert
                  type="info"
                  showIcon
                  title={`Уже действует ссылка для ${activeInvite.login}`}
                  description="Новую можно создать, когда её используют, она истечёт или вы её отзовёте"
                />
              ) : null}
              <InviteForm disabled={isFull || Boolean(activeInvite)} onCreate={invites.create} />
              {invites.created ? (
                <CreatedInvite
                  created={invites.created}
                  onClose={invites.dismissCreated}
                  onExpire={invites.expire}
                />
              ) : null}
            </Flex>

            <Divider titlePlacement="start">Действующая ссылка</Divider>
            <InvitesList
              invites={invites.invites}
              loading={invites.loading}
              onRevoke={invites.revoke}
              onExpire={invites.expire}
            />
          </Card>
        </Col>
      </Row>
    </>
  );
};
