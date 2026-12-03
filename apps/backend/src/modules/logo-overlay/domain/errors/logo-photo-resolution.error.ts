import { logoPhotoResolutionError } from 'constants/logo-overlay';

export class LogoPhotoResolutionError extends Error {
  constructor(width: number, height: number) {
    super(logoPhotoResolutionError(width, height));
    this.name = 'LogoPhotoResolutionError';
  }
}
