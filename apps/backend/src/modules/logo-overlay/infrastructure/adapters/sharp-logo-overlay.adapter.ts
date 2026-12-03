import { BadRequestException, Injectable } from '@nestjs/common';
import type { ImageMimeType } from 'constants/images';
import {
  isLogoPhotoResolutionSupported,
  LOGO_REF,
  roundLikePython,
  SVG_LOGO_RASTER_MAX_EDGE,
  type SvgPlacementType,
  toLogoPlacement,
  toSvgPlacement,
} from 'constants/logo-overlay';
import { LOGO_OVERLAY_SVG } from 'constants/logo-overlay-svg';
import sharp, { type OverlayOptions, type Sharp } from 'sharp';
import type {
  ILogoOverlayPort,
  SvgOverlayType,
} from '~/modules/logo-overlay/application/ports/logo-overlay.port';
import { LogoPhotoResolutionError } from '~/modules/logo-overlay/domain/errors/logo-photo-resolution.error';
import { detectImageMimeType } from '~/shared/utils/detect-image-mime-type';
import { createLimiter } from '~/shared/utils/limiter';

/** Растр логотипа — в 3 раза крупнее эталона: на фото он только уменьшается, как в app/images.py. */
const RASTER_SCALE = 3;
/** Фото в работе одновременно на весь сервер: каждое в несколько десятков мегапикселей занимает память. */
const MAX_PARALLEL = 2;

const PILL_PATTERN =
  /<rect\s+x="([0-9.]+)"\s+y="([0-9.]+)"\s+width="([0-9.]+)"\s+height="([0-9.]+)"\s+rx="([0-9.]+)"\s+fill="#F0EBDE"/i;
const PATTERN_RECT =
  /<rect\s+(?:[^>]*\s)?width="([0-9.]+)"\s+height="([0-9.]+)"[^>]*fill="url\(#pattern/i;
const ARTWORK = /xlink:href\s*=\s*["']data:image\/png;base64,([^"']+)["']/i;

const pixels = (value: number) => Math.max(1, roundLikePython(value));

/**
 * Логотип растром — как в app/images.py: SVG собирается заново из его частей — бежевая плашка
 * и PNG с буквами поверх, растянутый на свой прямоугольник. Тень плашки, как и там, не рисуется.
 */
const rasterizeLogo = async (): Promise<Buffer> => {
  const artwork = ARTWORK.exec(LOGO_OVERLAY_SVG);
  if (!artwork) throw new Error('В SVG логотипа нет PNG с буквами');

  const width = pixels(LOGO_REF.width * RASTER_SCALE);
  const height = pixels(LOGO_REF.height * RASTER_SCALE);
  const scale = width / LOGO_REF.width;
  const layers: OverlayOptions[] = [];

  const pill = PILL_PATTERN.exec(LOGO_OVERLAY_SVG);
  if (pill) {
    const [x, y, w, h, radius] = pill.slice(1).map(Number) as [
      number,
      number,
      number,
      number,
      number,
    ];
    // Pillow (rounded_rectangle) закрашивает и правый, и нижний край — плашка на пиксель шире и выше
    const rect =
      `<rect x="${roundLikePython(x * scale)}" y="${roundLikePython(y * scale)}" ` +
      `width="${pixels(w * scale) + 1}" height="${pixels(h * scale) + 1}" ` +
      `rx="${Math.max(0, roundLikePython(radius * scale))}" fill="#F0EBDE"/>`;
    layers.push({
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${rect}</svg>`,
      ),
      left: 0,
      top: 0,
    });
  }

  const pattern = PATTERN_RECT.exec(LOGO_OVERLAY_SVG);
  const artworkWidth = pattern ? Number(pattern[1]) : LOGO_REF.width;
  const artworkHeight = pattern ? Number(pattern[2]) : LOGO_REF.height;
  layers.push({
    input: await sharp(Buffer.from(artwork[1]!, 'base64'))
      .resize(pixels(artworkWidth * scale), pixels(artworkHeight * scale), {
        fit: 'fill',
        kernel: 'lanczos3',
      })
      .png()
      .toBuffer(),
    left: 0,
    top: 0,
  });

  return sharp({
    create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(layers)
    .png()
    .toBuffer();
};

/** Формат и качество — как у исходника, как в приложении: JPEG и WebP 92, PNG — сжатый без потерь. */
const encode = (image: Sharp, mimeType: ImageMimeType): Sharp => {
  if (mimeType === 'image/jpeg') return image.jpeg({ quality: 92, optimiseCoding: true });
  if (mimeType === 'image/webp') return image.webp({ quality: 92, effort: 4 });

  // фильтр строк — под каждую, как optimize=True у Pillow: фото в PNG выходит заметно легче
  return image.png({ compressionLevel: 9, adaptiveFiltering: true });
};

/**
 * Логотип на фото через sharp (libvips) — перенос overlay_logo из app/images.py: размер и место — от высоты
 * фото (toLogoPlacement), часть логотипа за краем фото обрезается. Размеры и положение
 * считаем по фото с учётом EXIF, как в браузере.
 */
@Injectable()
export class SharpLogoOverlayAdapter implements ILogoOverlayPort {
  private logo: Promise<Buffer> | null = null;
  private readonly limit = createLimiter(MAX_PARALLEL);

  prepareSvg(raster: Buffer, placement: SvgPlacementType): Promise<SvgOverlayType> {
    return this.limit(async () => {
      try {
        if (detectImageMimeType(raster) === 'image/png') {
          const image = sharp(raster, { limitInputPixels: SVG_LOGO_RASTER_MAX_EDGE ** 2 });
          const { format, width, height, pages } = await image.metadata();
          if (
            format === 'png' &&
            width &&
            height &&
            width <= SVG_LOGO_RASTER_MAX_EDGE &&
            height <= SVG_LOGO_RASTER_MAX_EDGE &&
            (pages ?? 1) === 1
          ) {
            await image.ensureAlpha().raw().toBuffer();
            return { raster, aspectRatio: width / height, placement };
          }
        }
      } catch {
        // Повреждённое изображение и превышение лимитов имеют один ответ API.
      }
      throw new BadRequestException('Не удалось прочитать изображение логотипа из SVG');
    });
  }

  apply(photo: Buffer, mimeType: ImageMimeType, svg?: SvgOverlayType): Promise<Buffer> {
    return this.limit(async () => {
      let image = sharp(photo);
      const {
        autoOrient: { width, height },
      } = await image.metadata();
      if (!width || !height) throw new Error('Не удалось прочитать размеры фото');
      if (!isLogoPhotoResolutionSupported(width, height))
        throw new LogoPhotoResolutionError(width, height);

      image = image.autoOrient();
      const placement = svg
        ? toSvgPlacement(width, height, svg.aspectRatio, svg.placement)
        : toLogoPlacement(height);
      const visibleWidth = Math.min(placement.width, width - placement.left);
      const visibleHeight = Math.min(placement.height, height - placement.top);

      if (visibleWidth > 0 && visibleHeight > 0) {
        const logo = await sharp(svg?.raster ?? (await this.rasterLogo()))
          .resize(placement.width, placement.height, { fit: 'fill', kernel: 'lanczos3' })
          // за край фото логотип выходит — видимая часть
          .extract({ left: 0, top: 0, width: visibleWidth, height: visibleHeight })
          .png()
          .toBuffer();
        image = image.composite([{ input: logo, left: placement.left, top: placement.top }]);
      }

      return encode(image, mimeType).toBuffer();
    });
  }

  /** Растр логотипа — один раз за процесс. */
  private rasterLogo(): Promise<Buffer> {
    this.logo ??= rasterizeLogo();

    return this.logo;
  }
}
