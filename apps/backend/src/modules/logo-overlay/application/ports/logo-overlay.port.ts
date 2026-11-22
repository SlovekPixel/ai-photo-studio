import type { ImageMimeType } from 'constants/images';

export const LOGO_OVERLAY_PORT = Symbol('ILogoOverlayPort');

/**
 * Фирменный логотип на фото — по раскладке приложения ai-logo-added (toLogoPlacement): размер от высоты
 * фото, справа, вылезающее за край обрезается. mimeType — формат результата. Не изображение — исключение.
 */
export interface ILogoOverlayPort {
  apply(photo: Buffer, mimeType: ImageMimeType): Promise<Buffer>;
}
