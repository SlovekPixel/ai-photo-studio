import { Alert, Typography } from 'antd';
import { LOGO_PHOTO_MIN_RESOLUTION } from 'constants/logo-overlay';
import { describeLogoSelection, logoSelectionError } from '../_helpers/logoSelection';
import type { CheckedLogoSelectionType } from '../_hooks/useLogoPhotoSelection';

export const LogoPhotoSelectionInfo = ({
  selection,
  checking,
}: {
  selection?: CheckedLogoSelectionType;
  checking: boolean;
}) => {
  const error = selection && logoSelectionError(selection);
  const invalidPhotos = selection?.invalidPhotos ?? [];

  return (
    <>
      <Typography.Text type="secondary">
        Минимальное разрешение фото — {LOGO_PHOTO_MIN_RESOLUTION}
      </Typography.Text>
      <Typography.Text type={error ? 'danger' : 'secondary'} role="status">
        {checking
          ? 'Проверяем разрешение фото…'
          : selection
            ? (error ??
              (invalidPhotos.length && !selection.files.length
                ? 'Подходящих фото нет'
                : describeLogoSelection(selection)))
            : 'Фото не выбраны'}
      </Typography.Text>
      {invalidPhotos.length > 0 ? (
        <Alert
          type="warning"
          showIcon
          title={`Нельзя загрузить фото: ${invalidPhotos.length}`}
          description={
            <details open={invalidPhotos.length === 1}>
              <summary>Причины</summary>
              <ul>
                {invalidPhotos.map(({ name, reason }, index) => (
                  <li key={`${name}:${index}`}>
                    {name} — {reason}
                  </li>
                ))}
              </ul>
            </details>
          }
        />
      ) : null}
    </>
  );
};
