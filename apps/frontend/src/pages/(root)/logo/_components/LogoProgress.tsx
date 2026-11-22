import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import { Button, Flex, Progress, Typography } from 'antd';
import type { LogoProgressType } from '../_hooks/useLogoGeneration';

interface LogoProgressProps {
  progress: LogoProgressType;
  onCancel: () => void;
}

/** Ход: сколько фото уже с логотипом. Отмена прерывает текущую часть. */
export const LogoProgress = ({ progress: { done, total }, onCancel }: LogoProgressProps) => (
  <Flex vertical gap="small" role="status" aria-label="Ход добавления логотипа">
    <Typography.Text>
      Обработано {done} из {total} фото
    </Typography.Text>
    <Progress percent={total > 0 ? Math.floor((done / total) * 100) : 0} status="active" />
    <Button icon={<StopOutlined />} onClick={onCancel} style={{ alignSelf: 'start' }}>
      Отменить
    </Button>
  </Flex>
);
