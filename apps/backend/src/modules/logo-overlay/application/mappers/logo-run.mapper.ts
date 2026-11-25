import type { PhotoType } from 'types/gallery';
import type { LogoRunType } from 'types/logo-overlay';
import type {
  LogoFileRecordType,
  LogoRunRecordType,
} from '~/modules/logo-overlay/domain/types/logo-run.type';

export const toLogoRun = (run: LogoRunRecordType): LogoRunType => ({
  id: run.id,
  name: run.name,
  ownerLogin: run.ownerLogin,
  kind: run.kind,
  filesCount: run.filesCount,
  totalBytes: run.totalBytes,
  createdAt: run.createdAt.toISOString(),
});

export const toLogoPhoto = (file: LogoFileRecordType): PhotoType => ({
  id: file.id,
  name: file.name,
  size: file.size,
});
