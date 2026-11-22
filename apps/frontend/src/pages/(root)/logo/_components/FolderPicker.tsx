import FolderOpenOutlined from '@ant-design/icons/es/icons/FolderOpenOutlined';
import { Button } from 'antd';
import { type ChangeEvent, useEffect, useRef } from 'react';
import { type LogoFolderType, toLogoFolder } from '../_helpers/logoFolder';

interface FolderPickerProps {
  disabled: boolean;
  onChange: (folder: LogoFolderType) => void;
}

/** «Выбрать папку»: все картинки папки вместе с вложенными. */
export const FolderPicker = ({ disabled, onChange }: FolderPickerProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  // в JSX-типах React атрибута webkitdirectory нет, а в DOM он есть во всех браузерах
  useEffect(() => {
    if (inputRef.current) inputRef.current.webkitdirectory = true;
  }, []);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const folder = toLogoFolder(Array.from(event.target.files ?? []));
    // та же папка, выбранная ещё раз, снова вызовет change
    event.target.value = '';
    onChange(folder);
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        aria-label="Папка с фото"
        onChange={handleChange}
      />
      <Button
        icon={<FolderOpenOutlined />}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        Выбрать папку
      </Button>
    </>
  );
};
