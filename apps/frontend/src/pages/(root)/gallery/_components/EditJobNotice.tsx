import { Alert, type AlertProps, Button, Flex } from 'antd';
import type { GenerationJobType } from 'types/generations';
import { Link } from '~/router/router';

interface EditJobNoticeProps {
  job: GenerationJobType;
  /** Показать готовую правку среди результатов генерации. */
  onShow: (job: GenerationJobType) => void;
  onClose: () => void;
}

/** Что с правкой сейчас: ждёт, идёт, готова или не получилась — и почему. */
const describeEdit = (
  job: GenerationJobType,
): { type: AlertProps['type']; title: string; description?: string; ready?: boolean } => {
  const item = job.items[0];
  const source = item?.label ?? '';

  switch (job.status) {
    case 'queued':
      return {
        type: 'info',
        title: `Правка «${source}» в очереди${job.queuePosition ? `: место ${job.queuePosition}` : ''}`,
        description: 'Генерации выполняются друг за другом',
      };
    case 'running':
    case 'stopping':
      return { type: 'info', title: `Правка «${source}» выполняется…` };
    case 'stopped':
      return { type: 'warning', title: `Правка «${source}» остановлена` };
    case 'failed':
      return {
        type: 'error',
        title: `Правка «${source}» не удалась`,
        description: job.error?.message,
      };
    case 'completed':
      return item?.status === 'done' && item.result
        ? {
            type: 'success',
            title: `Правка готова: «${item.result.name}»`,
            description: 'Она лежит в этой же генерации рядом с исходным результатом',
            ready: true,
          }
        : {
            type: 'error',
            title: `Правка «${source}» не удалась`,
            description: item?.error?.message,
          };
  }
};

/** Ход правки, запущенной из галереи; подробности — в истории генераций. */
export const EditJobNotice = ({ job, onShow, onClose }: EditJobNoticeProps) => {
  const { type, title, description, ready } = describeEdit(job);

  return (
    <Alert
      type={type}
      showIcon
      role="status"
      aria-label="Ход правки"
      closable={{ onClose, 'aria-label': 'Закрыть ход правки' }}
      title={title}
      description={
        <Flex vertical gap={4} align="start">
          {description ? <span>{description}</span> : null}
          <Flex gap="small" align="center" wrap>
            {ready ? (
              <Button size="small" type="primary" onClick={() => onShow(job)}>
                Показать
              </Button>
            ) : null}
            <Link to="/generations/history/:id" params={{ id: job.id }}>
              Вход и результат в истории
            </Link>
          </Flex>
        </Flex>
      }
    />
  );
};
