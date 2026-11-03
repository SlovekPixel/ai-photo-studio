import { useCountDown } from 'ahooks';
import { formatTimeLeft } from '~/helpers/formatTimeLeft';

interface TimeLeftProps {
  /** ISO-дата, до которой идёт отсчёт. */
  deadline: string;
  onEnd?: () => void;
}

/** Обратный отсчёт «4:59» до deadline, обновляется раз в секунду. */
export const TimeLeft = ({ deadline, onEnd }: TimeLeftProps) => {
  const [left] = useCountDown({ targetDate: deadline, onEnd });

  return <time dateTime={deadline}>{formatTimeLeft(left)}</time>;
};
