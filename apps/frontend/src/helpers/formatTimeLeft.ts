/** Оставшееся время как «4:59»; округление вверх — «0:00» только когда время действительно вышло. */
export const formatTimeLeft = (milliseconds: number): string => {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};
