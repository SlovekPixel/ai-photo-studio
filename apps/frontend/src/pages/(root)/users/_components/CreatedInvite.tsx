import { Alert, Typography } from 'antd';
import type { CreatedInviteType } from 'types/users';
import { TimeLeft } from '~/components/TimeLeft';

interface CreatedInviteProps {
  created: CreatedInviteType;
  onClose: () => void;
  onExpire: () => void;
}

const COPY_TOOLTIPS = ['Скопировать ссылку', 'Скопировано'];

/** Только что созданная ссылка. Токен бэкенд отдаёт один раз — другого шанса скопировать не будет. */
export const CreatedInvite = ({
  created: { token, invite },
  onClose,
  onExpire,
}: CreatedInviteProps) => {
  const link = new URL(`/invite/${token}`, window.location.origin).href;

  return (
    <Alert
      type="success"
      showIcon
      closable={{ onClose, 'aria-label': 'Скрыть ссылку' }}
      title={`Ссылка для ${invite.login}`}
      description={
        <>
          <Typography.Paragraph
            copyable={{ text: link, tooltips: COPY_TOOLTIPS }}
            style={{ wordBreak: 'break-all' }}
          >
            {link}
          </Typography.Paragraph>
          <Typography.Text type="secondary">
            Действует ещё <TimeLeft deadline={invite.expiresAt} onEnd={onExpire} />. Ссылка
            показывается один раз — скопируйте и отправьте её сейчас. Пока она действует, новую
            создать нельзя.
          </Typography.Text>
        </>
      }
    />
  );
};
