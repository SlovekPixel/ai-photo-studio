import { Alert, type AlertProps, Typography } from 'antd';
import type { ReactNode } from 'react';
import type { UploadActionType, UploadReportType } from '../_hooks/usePhotoSetUpload';

interface UploadReportProps {
  report: UploadReportType;
  onClose: () => void;
}

const WORDING: Record<
  UploadActionType,
  {
    cancelled: string;
    failed: string;
    done: string;
    nothing: string;
    leftover: string;
    rejected: string;
    close: string;
  }
> = {
  upload: {
    cancelled: 'Загрузка отменена',
    failed: 'Загрузка прервалась',
    done: 'загружен',
    nothing: 'Ни одно фото не принято',
    leftover: 'с загруженными фото',
    rejected: 'Не приняты',
    close: 'Закрыть итог загрузки',
  },
  copy: {
    cancelled: 'Копирование отменено',
    failed: 'Копирование прервалось',
    done: 'собран',
    nothing: 'Ни одно фото не скопировано',
    leftover: 'со скопированными фото',
    rejected: 'Не скопированы',
    close: 'Закрыть итог копирования',
  },
};

const describeOutcome = ({
  action,
  setId,
  setName,
  outcome,
  totalFiles,
  uploaded,
  rejected,
}: UploadReportType): { type: AlertProps['type']; title: string; hint?: string } => {
  const words = WORDING[action];
  const counted = `${uploaded} из ${totalFiles} фото`;
  const leftover = setId
    ? `Набор «${setName}» остался ${words.leftover} — удалите его, если он не нужен`
    : 'Набор не создан';

  if (outcome === 'cancelled')
    return { type: 'info', title: `${words.cancelled}: ${counted}`, hint: leftover };
  if (outcome === 'failed')
    return { type: 'error', title: `${words.failed}: ${counted}`, hint: leftover };
  if (uploaded === 0) return { type: 'error', title: words.nothing, hint: 'Набор не создан' };
  if (rejected.length > 0)
    return { type: 'warning', title: `Набор «${setName}» ${words.done}: ${counted}` };

  return { type: 'success', title: `Набор «${setName}» ${words.done}: ${uploaded} фото` };
};

/** Итог загрузки или копирования: сколько принято и почему не приняты остальные. */
export const UploadReport = ({ report, onClose }: UploadReportProps) => {
  const { type, title, hint } = describeOutcome(report);
  const words = WORDING[report.action];
  const description: ReactNode = (
    <>
      {hint ? <div>{hint}</div> : null}
      {report.rejected.length > 0 ? (
        <Typography.Paragraph
          ellipsis={{ rows: 3, expandable: true, symbol: 'все' }}
          style={{ marginBottom: 0 }}
        >
          {words.rejected} ({report.rejected.length}):{' '}
          {report.rejected.map(({ name, reason }) => `${name} — ${reason}`).join('; ')}
        </Typography.Paragraph>
      ) : null}
    </>
  );
  const hasDescription = Boolean(hint) || report.rejected.length > 0;

  return (
    <Alert
      type={type}
      showIcon
      closable={{ onClose, 'aria-label': words.close }}
      title={title}
      description={hasDescription ? description : undefined}
    />
  );
};
