import { Alert, type AlertProps, Typography } from 'antd';
import type { LogoReportType } from '../_hooks/useLogoGeneration';

interface LogoReportProps {
  report: LogoReportType;
  onClose: () => void;
}

const describe = ({
  runId,
  runName,
  outcome,
  total,
  processed,
  rejected,
}: LogoReportType): { type: AlertProps['type']; title: string; hint?: string } => {
  const counted = `${processed} из ${total} фото`;
  const leftover = runId ? `Обработанные фото — в архиве «${runName}»` : 'Ничего не сохранено';

  if (outcome === 'cancelled')
    return { type: 'info', title: `Отменено: ${counted}`, hint: leftover };
  if (outcome === 'failed')
    return { type: 'error', title: `Прервалось: обработано ${counted}`, hint: leftover };
  if (processed === 0) return { type: 'error', title: 'Ни одно фото не обработано' };
  if (rejected.length > 0) return { type: 'warning', title: `Готово: обработано ${counted}` };

  return { type: 'success', title: `Готово: обработано ${processed} фото` };
};

/** Итог: сколько фото получили логотип и почему не получили остальные. */
export const LogoReport = ({ report, onClose }: LogoReportProps) => {
  const { type, title, hint } = describe(report);
  const hasDescription = Boolean(hint) || report.rejected.length > 0;

  return (
    <Alert
      type={type}
      showIcon
      closable={{ onClose, 'aria-label': 'Закрыть итог' }}
      title={title}
      description={
        hasDescription ? (
          <>
            {hint ? <div>{hint}</div> : null}
            {report.rejected.length > 0 ? (
              <Typography.Paragraph
                ellipsis={{ rows: 3, expandable: true, symbol: 'все' }}
                style={{ marginBottom: 0 }}
              >
                Не обработаны ({report.rejected.length}):{' '}
                {report.rejected.map(({ name, reason }) => `${name} — ${reason}`).join('; ')}
              </Typography.Paragraph>
            ) : null}
          </>
        ) : undefined
      }
    />
  );
};
