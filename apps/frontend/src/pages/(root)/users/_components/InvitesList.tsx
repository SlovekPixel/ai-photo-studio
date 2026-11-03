import ClockCircleOutlined from '@ant-design/icons/es/icons/ClockCircleOutlined';
import { Button, Flex, Listy, Popconfirm, Spin, Typography } from 'antd';
import type { InviteType } from 'types/users';
import { TimeLeft } from '~/components/TimeLeft';

interface InvitesListProps {
  invites: InviteType[];
  loading: boolean;
  onRevoke: (login: string) => Promise<void>;
  onExpire: () => void;
}

/** Неиспользованная ссылка держит место в лимите, пока её не используют, она не истечёт или её не отзовут. */
export const InvitesList = ({ invites, loading, onRevoke, onExpire }: InvitesListProps) => (
  <Spin spinning={loading}>
    {invites.length === 0 ? (
      <Typography.Text type="secondary">Нет действующей ссылки</Typography.Text>
    ) : (
      <Listy<InviteType>
        items={invites}
        rowKey="login"
        itemRender={(invite) => (
          <Flex justify="space-between" align="center" gap="small" wrap>
            <Flex vertical>
              <Typography.Text strong>{invite.login}</Typography.Text>
              <Typography.Text type="secondary">{invite.description}</Typography.Text>
            </Flex>
            <Flex align="center" gap="small">
              <Typography.Text
                type="secondary"
                aria-label={`Ссылка для ${invite.login} действует ещё`}
              >
                <ClockCircleOutlined /> <TimeLeft deadline={invite.expiresAt} onEnd={onExpire} />
              </Typography.Text>
              <Popconfirm
                title={`Отозвать ссылку для ${invite.login}?`}
                description="Она сразу перестанет работать"
                okText="Отозвать"
                okButtonProps={{ danger: true }}
                // ошибку уже показал глобальный toast из apiInstance
                onConfirm={() => onRevoke(invite.login).catch(() => undefined)}
              >
                <Button type="link" size="small" danger>
                  Отозвать
                </Button>
              </Popconfirm>
            </Flex>
          </Flex>
        )}
      />
    )}
  </Spin>
);
