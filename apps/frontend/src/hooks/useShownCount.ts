import { useMemoizedFn } from 'ahooks';
import { useState } from 'react';

// списки фото — до тысяч: дорисовываются порциями по мере прокрутки
const PAGE_SIZE = 60;

/** Сколько элементов длинного списка показано; showMore — следующая порция. */
export const useShownCount = (pageSize = PAGE_SIZE) => {
  const [shown, setShown] = useState(pageSize);
  const showMore = useMemoizedFn(() => setShown((count) => count + pageSize));

  return { shown, showMore };
};
