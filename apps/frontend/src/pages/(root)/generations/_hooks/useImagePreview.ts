import { useEffect, useState } from 'react';

interface PreviewType {
  file: File;
  url: string;
}

/**
 * Превью выбранного файла как data URL (CSP пускает data: в img-src).
 * Состояние помнит, для какого файла превью: после смены файла старое не показывается.
 */
export const useImagePreview = (file: File | undefined): string | undefined => {
  const [preview, setPreview] = useState<PreviewType | null>(null);

  useEffect(() => {
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPreview({ file, url: reader.result });
    };
    reader.readAsDataURL(file);

    return () => reader.abort();
  }, [file]);

  return preview && preview.file === file ? preview.url : undefined;
};
