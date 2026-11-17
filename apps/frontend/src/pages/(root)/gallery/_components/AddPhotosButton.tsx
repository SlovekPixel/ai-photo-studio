import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import { App, Button, Tooltip } from 'antd';
import { PHOTO_MAX_SIZE_MB, PHOTO_SET_MAX_PHOTOS } from 'constants/gallery';
import { IMAGE_EXTENSIONS } from 'constants/images';
import { type ChangeEvent, useRef } from 'react';
import type { PhotoSetType, RejectedPhotoType } from 'types/gallery';
import { formatBytes } from '~/helpers/formatBytes';
import { toFolderSelection } from '../_helpers/folderSelection';

interface AddPhotosButtonProps {
  set: PhotoSetType;
  /** Сколько ещё влезает в хранилище. */
  freeBytes: number;
  /** Идёт загрузка или хранилище не настроено — новую не начать. */
  disabled: boolean;
  /** skipped — файлы, отсеянные ещё при выборе: не фото, пустые, больше лимита. */
  onAdd: (set: PhotoSetType, files: File[], skipped: RejectedPhotoType[]) => void;
}

const ACCEPT = IMAGE_EXTENSIONS.join(',');

/**
 * Новые фото с компьютера — в готовый набор: можно выбрать сколько угодно файлов.
 * Те же правила, что и у папки нового набора; занятые в наборе имена отклонит бэкенд и назовёт в итоге.
 */
export const AddPhotosButton = ({ set, freeBytes, disabled, onAdd }: AddPhotosButtonProps) => {
  const { message } = App.useApp();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    // без пути файлы считаются лежащими в самой папке — правила те же
    const { files, totalBytes, skipped } = toFolderSelection(Array.from(event.target.files ?? []));
    // те же файлы, выбранные ещё раз, снова вызовут change
    event.target.value = '';

    if (files.length === 0) {
      void message.warning('Среди выбранных файлов нет фото PNG, JPEG или WebP');
      return;
    }
    if (set.photosCount + files.length > PHOTO_SET_MAX_PHOTOS) {
      void message.error(
        `В наборе может быть не больше ${PHOTO_SET_MAX_PHOTOS} фото: сейчас ${set.photosCount}, добавляется ${files.length}`,
      );
      return;
    }
    if (totalBytes > freeBytes) {
      void message.error(
        `Не хватает места: фото занимают ${formatBytes(totalBytes)}, а свободно ${formatBytes(Math.max(freeBytes, 0))}`,
      );
      return;
    }

    onAdd(set, files, skipped);
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        accept={ACCEPT}
        aria-label="Фото для добавления в набор"
        onChange={handleChange}
      />
      <Tooltip title={`PNG, JPEG и WebP до ${PHOTO_MAX_SIZE_MB} МБ; имена в наборе не повторяются`}>
        <Button
          icon={<PlusOutlined />}
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          Добавить фото
        </Button>
      </Tooltip>
    </>
  );
};
