import {
  SVG_LOGO_MAX_FILE_BYTES,
  SVG_LOGO_RASTER_MAX_BYTES,
  SVG_LOGO_RASTER_MAX_EDGE,
} from 'constants/logo-overlay';

export interface PreparedSvgLogoType {
  name: string;
  raster: Blob;
  aspectRatio: number;
  naturalHeight: number;
}

const exportPng = async (image: HTMLImageElement, aspectRatio: number, edge: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(edge * Math.min(1, aspectRatio)));
  canvas.height = Math.max(1, Math.round(edge * Math.min(1, 1 / aspectRatio)));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Не удалось подготовить изображение из SVG');

  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const raster = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Не удалось подготовить изображение из SVG')),
      'image/png',
    ),
  );

  return { raster, aspectRatio: canvas.width / canvas.height };
};

export const prepareSvgLogo = async (file: File): Promise<PreparedSvgLogoType> => {
  if (!file.name.toLowerCase().endsWith('.svg') || file.size === 0)
    throw new Error('Выберите файл SVG');
  if (file.size > SVG_LOGO_MAX_FILE_BYTES) throw new Error('Файл SVG должен быть не больше 2 МБ');

  const source = await file.text();
  const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
  const svg = parsed.documentElement;
  if (
    parsed.doctype ||
    svg.localName !== 'svg' ||
    svg.namespaceURI !== 'http://www.w3.org/2000/svg'
  )
    throw new Error('Не удалось прочитать SVG');

  // SVG загружается в режиме изображения и преобразуется в PNG для превью и сервера.
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth, naturalHeight } = image;
    if (!naturalWidth || !naturalHeight) throw new Error('Не удалось прочитать размеры SVG');

    const aspectRatio = naturalWidth / naturalHeight;
    const output = await exportPng(image, aspectRatio, SVG_LOGO_RASTER_MAX_EDGE);
    const prepared =
      output.raster.size >= SVG_LOGO_RASTER_MAX_BYTES
        ? await exportPng(image, aspectRatio, 1400)
        : output;

    return { name: file.name, naturalHeight, ...prepared };
  } catch {
    throw new Error('Не удалось отрисовать SVG. Проверьте, что файл открывается как изображение.');
  } finally {
    URL.revokeObjectURL(url);
  }
};
