import FolderOpenOutlined from '@ant-design/icons/es/icons/FolderOpenOutlined';
import FolderOutlined from '@ant-design/icons/es/icons/FolderOutlined';
import { Button, Flex, Typography } from 'antd';
import { PHOTO_MAX_SIZE_MB } from 'constants/gallery';
import { type ChangeEvent, useEffect, useRef } from 'react';
import { formatBytes } from '~/helpers/formatBytes';
import { type FolderSelectionType, toFolderSelection } from '../_helpers/folderSelection';

interface FolderFieldProps {
  /** id от Form.Item: подпись поля ведёт на input. */
  id?: string;
  value?: FolderSelectionType;
  onChange?: (folder: FolderSelectionType) => void;
}

const FolderSummary = ({ folder }: { folder: FolderSelectionType }) => (
  <Flex vertical gap={4}>
    <Typography.Text>
      <FolderOutlined /> {folder.folderName || 'Папка'}: {folder.files.length} фото,{' '}
      {formatBytes(folder.totalBytes)}
    </Typography.Text>
    {folder.skipped.length > 0 ? (
      <Typography.Paragraph
        type="secondary"
        ellipsis={{ rows: 2, expandable: true, symbol: 'все' }}
        style={{ marginBottom: 0 }}
      >
        Не загрузятся ({folder.skipped.length}):{' '}
        {folder.skipped.map(({ name, reason }) => `${name} — ${reason}`).join('; ')}
      </Typography.Paragraph>
    ) : null}
    {folder.nestedCount > 0 ? (
      <Typography.Text type="secondary">
        Вложенные папки не загружаются: пропущено файлов — {folder.nestedCount}
      </Typography.Text>
    ) : null}
  </Flex>
);

/** Выбор папки с компьютера: файлы никуда не уходят, пока форму не отправили. */
export const FolderField = ({ id, value, onChange }: FolderFieldProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  // в JSX-типах React атрибута webkitdirectory нет, а в DOM он есть во всех браузерах
  useEffect(() => {
    if (inputRef.current) inputRef.current.webkitdirectory = true;
  }, []);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const folder = toFolderSelection(Array.from(event.target.files ?? []));
    // та же папка, выбранная ещё раз, снова вызовет change
    event.target.value = '';
    onChange?.(folder);
  };

  return (
    <Flex vertical gap="small" align="start">
      <input ref={inputRef} id={id} type="file" multiple hidden onChange={handleChange} />
      <Button icon={<FolderOpenOutlined />} onClick={() => inputRef.current?.click()}>
        {value ? 'Выбрать другую папку' : 'Выбрать папку'}
      </Button>
      {value ? (
        <FolderSummary folder={value} />
      ) : (
        <Typography.Text type="secondary">
          Возьмутся PNG, JPEG и WebP до {PHOTO_MAX_SIZE_MB} МБ из самой папки, без вложенных папок
        </Typography.Text>
      )}
    </Flex>
  );
};
