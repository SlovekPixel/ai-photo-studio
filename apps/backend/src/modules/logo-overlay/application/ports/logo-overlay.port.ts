import type { ImageMimeType } from 'constants/images';
import type { SvgPlacementType } from 'constants/logo-overlay';

export const LOGO_OVERLAY_PORT = Symbol('ILogoOverlayPort');

export interface SvgOverlayType {
  raster: Buffer;
  aspectRatio: number;
  placement: SvgPlacementType;
}

/**
 * Фирменный логотип на фото — по раскладке приложения ai-logo-added (toLogoPlacement): размер от высоты
 * фото, справа, вылезающее за край обрезается. mimeType — формат результата. Не изображение — исключение.
 */
export interface ILogoOverlayPort {
  prepareSvg(raster: Buffer, placement: SvgPlacementType): Promise<SvgOverlayType>;
  apply(photo: Buffer, mimeType: ImageMimeType, svg?: SvgOverlayType): Promise<Buffer>;
}
