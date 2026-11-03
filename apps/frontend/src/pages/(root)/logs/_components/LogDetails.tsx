import { Descriptions, type DescriptionsProps } from 'antd';
import type { LogEntryType } from 'types/logs';

interface LogDetailsProps {
  log: LogEntryType;
}

/** Полная запись: в таблице комментарий обрезан, а у ошибок в нём бывает stack. */
export const LogDetails = ({ log }: LogDetailsProps) => {
  const items: DescriptionsProps['items'] = [
    { key: 'message', label: 'Событие', children: log.message },
    ...(log.comment
      ? [
          {
            key: 'comment',
            label: 'Комментарий',
            children: <span style={{ whiteSpace: 'pre-wrap' }}>{log.comment}</span>,
          },
        ]
      : []),
    ...(log.durationMs === undefined
      ? []
      : [{ key: 'duration', label: 'Длительность', children: `${log.durationMs} мс` }]),
  ];

  return <Descriptions size="small" column={1} items={items} />;
};
