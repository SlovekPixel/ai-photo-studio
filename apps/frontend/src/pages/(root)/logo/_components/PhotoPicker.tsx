import FolderOpenOutlined from '@ant-design/icons/es/icons/FolderOpenOutlined';
import PictureOutlined from '@ant-design/icons/es/icons/PictureOutlined';
import { Button, Flex } from 'antd';
import { IMAGE_EXTENSIONS } from 'constants/images';
import { type ChangeEvent, useEffect, useRef } from 'react';

interface PhotoPickerProps {
  disabled: boolean;
  onChange: (files: File[]) => void;
}

const ACCEPT = IMAGE_EXTENSIONS.join(',');

export const PhotoPicker = ({ disabled, onChange }: PhotoPickerProps) => {
  const folderInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);

  // JSX-типы React не описывают webkitdirectory, поэтому задаём свойство DOM.
  useEffect(() => {
    if (folderInputRef.current) folderInputRef.current.webkitdirectory = true;
  }, []);

  const handleChange = ({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(currentTarget.files ?? []);
    // повторный выбор той же папки или тех же файлов снова вызовет change
    currentTarget.value = '';
    onChange(files);
  };

  return (
    <Flex gap="small" wrap>
      <input
        ref={folderInputRef}
        type="file"
        multiple
        hidden
        disabled={disabled}
        aria-label="Папка с фото"
        onChange={handleChange}
      />
      <Button
        icon={<FolderOpenOutlined aria-hidden />}
        disabled={disabled}
        onClick={() => folderInputRef.current?.click()}
      >
        Выбрать папку
      </Button>
      <input
        ref={filesInputRef}
        type="file"
        multiple
        hidden
        disabled={disabled}
        accept={ACCEPT}
        aria-label="Фото для обработки"
        onChange={handleChange}
      />
      <Button
        icon={<PictureOutlined aria-hidden />}
        disabled={disabled}
        onClick={() => filesInputRef.current?.click()}
      >
        Выбрать фото
      </Button>
    </Flex>
  );
};
