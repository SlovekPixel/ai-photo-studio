import { useLatest } from 'ahooks';
import { useEffect, useState } from 'react';

type BlobUrlKeyType = string | Blob;

interface BlobUrlStateType {
  key: BlobUrlKeyType;
  url: string | null;
  failed: boolean;
}

/**
 * Object URL файла для <img> (CSP пускает blob: в img-src). <img> не умеет слать access-токен,
 * поэтому файл приходит fetch'ем — его делает load. Ключ — что за файл: сменился — грузится новый.
 * URL освобождается, когда файл сменили или ушли со страницы; состояние помнит, для какого он файла.
 */
export const useBlobUrl = (
  key: BlobUrlKeyType | null | undefined,
  load: (signal: AbortSignal) => Promise<Blob>,
) => {
  const [state, setState] = useState<BlobUrlStateType | null>(null);
  const loadRef = useLatest(load);

  useEffect(() => {
    if (!key) return;

    const controller = new AbortController();
    let url: string | null = null;

    loadRef
      .current(controller.signal)
      .then((blob) => {
        // ответ успел прийти, а файл уже сменили: URL не создаём — его некому освободить
        if (controller.signal.aborted) return;

        url = URL.createObjectURL(blob);
        setState({ key, url, failed: false });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, url: null, failed: true });
      });

    return () => {
      controller.abort();
      if (!url) return;

      URL.revokeObjectURL(url);
      // листнули A → B → A быстрее загрузки: освобождённый URL файла A показывать нельзя
      const revoked = url;
      setState((current) => (current?.url === revoked ? null : current));
    };
  }, [key, loadRef]);

  const current = state?.key === key ? state : null;

  return { url: current?.url ?? null, failed: current?.failed ?? false };
};
