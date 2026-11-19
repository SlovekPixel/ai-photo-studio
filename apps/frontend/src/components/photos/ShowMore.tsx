import { useInViewport } from 'ahooks';
import { useRef } from 'react';
import { PRELOAD_MARGIN } from './preloadMargin';

/**
 * Невидимая метка в конце показанной порции: подошла к экрану — пора дорисовать следующую.
 * Ключ — число показанных: новая порция — новый наблюдатель, и метка, оставшаяся у экрана, сработает снова.
 */
export const ShowMore = ({ onShow }: { onShow: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);

  useInViewport(ref, {
    rootMargin: PRELOAD_MARGIN,
    callback: (entry) => {
      if (entry.isIntersecting) onShow();
    },
  });

  return <div ref={ref} />;
};
