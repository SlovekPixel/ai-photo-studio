/**
 * «Добавление логотипа» — перенос приложения ai-logo-added: фирменный логотип на каждое фото из папки.
 * Раскладка — по макету Figma 900×1200: на фото высотой 1200 px логотип 484×415.38, сверху 24 px, видимая
 * плашка — в 650 px от левого края (может выйти за правый край — лишнее обрезается). На фото другой высоты
 * всё масштабируется от высоты. Числа — из app/images.py, одни для превью на сайте и для бэкенда.
 */
export const LOGO_REF = {
  photoHeight: 1200,
  width: 484,
  height: 415.38,
  top: 24,
  /** От левого края фото до видимой плашки логотипа. */
  left: 650,
  /** Где плашка начинается в artboard SVG: левее неё — прозрачные поля. */
  svgPillX: 87.3281,
} as const;

/** В одном запуске — не больше стольких фото, каждое — не больше 10 МБ (как в приложении). */
export const LOGO_RUN_MAX_PHOTOS = 200;
export const LOGO_PHOTO_MAX_SIZE_MB = 10;
export const LOGO_PHOTO_MAX_SIZE_BYTES = LOGO_PHOTO_MAX_SIZE_MB * 1024 * 1024;
export const LOGO_PHOTO_MIN_WIDTH = 1800;
export const LOGO_PHOTO_MIN_HEIGHT = 2400;
export const LOGO_PHOTO_MIN_RESOLUTION = `${LOGO_PHOTO_MIN_WIDTH}×${LOGO_PHOTO_MIN_HEIGHT} px`;

export const isLogoPhotoResolutionSupported = (width: number, height: number) =>
  width >= LOGO_PHOTO_MIN_WIDTH && height >= LOGO_PHOTO_MIN_HEIGHT;

export const logoPhotoResolutionError = (width: number, height: number) =>
  `Фото ${width}×${height} px слишком маленькое. Минимум — ${LOGO_PHOTO_MIN_RESOLUTION}.`;
export const SVG_LOGO_MAX_FILE_BYTES = 2 * 1024 * 1024;
export const SVG_LOGO_RASTER_MAX_BYTES = 8 * 1024 * 1024;
export const SVG_LOGO_RASTER_MAX_EDGE = 3072;
export const SVG_LOGO_MIN_HEIGHT = 0.01;

/**
 * У пользователя идёт один запуск за раз. Запуск, в который столько минут не приходят фото (вкладку закрыли
 * посреди обработки), освобождается сам.
 */
export const LOGO_RUN_IDLE_MINUTES = 2;

/** Папка бакета S3 для фото с логотипом: logo-overlays/<ID запуска>/<имя фото>. */
export const LOGO_STORAGE_FOLDER = 'logo-overlays';

export interface LogoPlacementType {
  width: number;
  height: number;
  top: number;
  /** Левый край artboard логотипа — с учётом его прозрачных полей. */
  left: number;
  /** Левый край видимой плашки — для подписи на сайте. */
  pillLeft: number;
}

/** Доля высоты фото и доли свободного пространства от его левого и верхнего края. */
export interface SvgPlacementType {
  height: number;
  x: number;
  y: number;
}

/** Округление как у Python round(): ровно .5 — к чётному. Иначе размеры на границе разошлись бы на пиксель. */
export const roundLikePython = (value: number): number => {
  const floor = Math.floor(value);
  const fraction = value - floor;
  if (fraction !== 0.5) return Math.round(value);

  return floor % 2 === 0 ? floor : floor + 1;
};

/** Где ляжет логотип на фото высотой photoHeight — одинаково в превью и при наложении. */
export const toLogoPlacement = (photoHeight: number): LogoPlacementType => {
  const scale = Math.max(1, photoHeight) / LOGO_REF.photoHeight;

  return {
    width: Math.max(1, roundLikePython(LOGO_REF.width * scale)),
    height: Math.max(1, roundLikePython(LOGO_REF.height * scale)),
    top: Math.max(0, roundLikePython(LOGO_REF.top * scale)),
    left: Math.max(0, roundLikePython((LOGO_REF.left - LOGO_REF.svgPillX) * scale)),
    pillLeft: roundLikePython(LOGO_REF.left * scale),
  };
};

export const toSvgPlacement = (
  photoWidth: number,
  photoHeight: number,
  aspectRatio: number,
  placement: SvgPlacementType,
) => {
  const fittedHeight = Math.min(photoHeight * placement.height, photoWidth / aspectRatio);
  const width = Math.max(1, roundLikePython(fittedHeight * aspectRatio));
  const height = Math.max(1, roundLikePython(fittedHeight));

  return {
    width,
    height,
    left: roundLikePython((photoWidth - width) * placement.x),
    top: roundLikePython((photoHeight - height) * placement.y),
  };
};
