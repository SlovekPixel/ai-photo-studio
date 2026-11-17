import { Alert, type AlertProps, Typography } from 'antd';
import type { ReactNode } from 'react';
import type { UploadActionType, UploadReportType } from '../_hooks/usePhotoSetUpload';

interface UploadReportProps {
  report: UploadReportType;
  onClose: () => void;
}

interface WordingType {
  cancelled: string;
  failed: string;
  /** Заголовок удачного итога: сколько фото и куда. */
  done: (setName: string, counted: string) => string;
  nothing: string;
  /** Что осталось после прерванной загрузки; setId — набор жив. */
  leftover: (setName: string, setId: string | null) => string;
  /** Подсказка, когда не прошло ни одно фото. */
  nothingHint?: string;
  rejected: string;
  close: string;
}

const newSetLeftover = (what: string) => (setName: string, setId: string | null) =>
  setId ? `Набор «${setName}» остался ${what} — удалите его, если он не нужен` : 'Набор не создан';

const WORDING: Record<UploadActionType, WordingType> = {
  upload: {
    cancelled: 'Загрузка отменена',
    failed: 'Загрузка прервалась',
    done: (setName, counted) => `Набор «${setName}» загружен: ${counted}`,
    nothing: 'Ни одно фото не принято',
    leftover: newSetLeftover('с загруженными фото'),
    nothingHint: 'Набор не создан',
    rejected: 'Не приняты',
    close: 'Закрыть итог загрузки',
  },
  copy: {
    cancelled: 'Копирование отменено',
    failed: 'Копирование прервалось',
    done: (setName, counted) => `Набор «${setName}» собран: ${counted}`,
    nothing: 'Ни одно фото не скопировано',
    leftover: newSetLeftover('со скопированными фото'),
    nothingHint: 'Набор не создан',
    rejected: 'Не скопированы',
    close: 'Закрыть итог копирования',
  },
  append: {
    cancelled: 'Добавление отменено',
    failed: 'Добавление прервалось',
    done: (setName, counted) => `Добавлено в «${setName}»: ${counted}`,
    nothing: 'Ни одно фото не добавлено',
    leftover: () => 'Фото, которые успели загрузиться, остались в наборе',
    rejected: 'Не добавлены',
    close: 'Закрыть итог добавления',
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
  const leftover = words.leftover(setName, setId);

  if (outcome === 'cancelled')
    return { type: 'info', title: `${words.cancelled}: ${counted}`, hint: leftover };
  if (outcome === 'failed')
    return { type: 'error', title: `${words.failed}: ${counted}`, hint: leftover };
  if (uploaded === 0) return { type: 'error', title: words.nothing, hint: words.nothingHint };
  if (rejected.length > 0) return { type: 'warning', title: words.done(setName, counted) };

  return { type: 'success', title: words.done(setName, `${uploaded} фото`) };
};

/** Итог загрузки, копирования или добавления: сколько принято и почему не приняты остальные. */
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
