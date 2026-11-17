import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import HighlightOutlined from '@ant-design/icons/es/icons/HighlightOutlined';
import LeftOutlined from '@ant-design/icons/es/icons/LeftOutlined';
import RightOutlined from '@ant-design/icons/es/icons/RightOutlined';
import { useMemoizedFn, useRequest } from 'ahooks';
import {
  Button,
  Checkbox,
  Empty,
  Flex,
  Image,
  Pagination,
  Popconfirm,
  Spin,
  theme,
  Tooltip,
  Typography,
} from 'antd';
import { type CSSProperties, type MouseEvent, useEffect, useRef, useState } from 'react';
import type { PhotoType } from 'types/gallery';
import { formatBytes } from '~/helpers/formatBytes';
import { isControlTarget, isTypingTarget } from '~/helpers/isTypingTarget';
import { getFileBlob } from '../_api';
import { usePhotoUrl } from '../_hooks/usePhotoUrl';

const STAGE_HEIGHT = '60vh';
// пока листают, следующее фото впрок не качаем — только когда задержались на текущем
const PREFETCH_DELAY_MS = 300;

const IMAGE_STYLES = {
  root: { maxWidth: '100%', maxHeight: '100%' },
  image: { maxWidth: '100%', maxHeight: STAGE_HEIGHT, objectFit: 'contain' },
} satisfies Record<string, CSSProperties>;

const navButtonStyle = (side: 'left' | 'right'): CSSProperties => ({
  position: 'absolute',
  top: '50%',
  [side]: 12,
  transform: 'translateY(-50%)',
});

export interface PhotoSelectionType {
  isSelected: (photo: PhotoType) => boolean;
  toggle: (photo: PhotoType) => void;
}

interface PhotoViewerProps {
  /** Откуда брать файлы: фото набора или результаты генерации (toFilesPath). */
  filesPath: string;
  photos: PhotoType[];
  emptyText?: string;
  /** Отбор фото для нового набора: флажок у фото и пробел на клавиатуре. */
  selection?: PhotoSelectionType;
  /** Удалить фото — только тому, кто может менять набор. */
  onDelete?: (photo: PhotoType) => Promise<void>;
  /** Точечная правка результата — автору генерации и администратору. */
  onEdit?: (photo: PhotoType) => void;
  /** Почему править сейчас нельзя (уже идёт правка) — кнопка неактивна, причина в подсказке. */
  editDisabledReason?: string;
  /** Перейти к этому фото, как только оно есть в списке: например, к готовой правке. */
  focusPhotoId?: string | null;
}

/**
 * Набор по одному фото: стрелки на экране и ← → на клавиатуре, номер можно ввести в пагинации.
 * Фото грузятся по одному — набор на гигабайты не качается целиком; клик открывает фото на весь экран.
 * Удалённое фото уступает место следующему.
 */
export const PhotoViewer = ({
  filesPath,
  photos,
  emptyText = 'В наборе нет фото',
  selection,
  onDelete,
  onEdit,
  editDisabledReason,
  focusPhotoId,
}: PhotoViewerProps) => {
  const { token } = theme.useToken();
  const [index, setIndex] = useState(0);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const focusIndex = focusPhotoId ? photos.findIndex(({ id }) => id === focusPhotoId) : -1;

  // Правка появилась в списке — показываем её один раз; дальше листают как обычно,
  // и удаление соседнего фото назад к ней не вернёт. Состояние правится прямо при рендере, без эффекта
  if ((focusPhotoId ?? null) !== focusedId && (!focusPhotoId || focusIndex !== -1)) {
    setFocusedId(focusPhotoId ?? null);
    if (focusPhotoId) setIndex(focusIndex);
  }
  // набор могли дозагрузить или обновить — номер не выходит за край
  const current = Math.min(index, photos.length - 1);
  const photo = photos[current];
  const nextId = photos[current + 1]?.id;
  const { url, failed } = usePhotoUrl(filesPath, photo?.id);
  const stageRef = useRef<HTMLDivElement>(null);

  // Клик мышью по стрелке переводит фокус на сцену, а не на кнопку: ← → и пробел дальше работают для просмотра —
  // не остаются в поле выбора набора и не нажимают кнопку ещё раз
  const focusStage = (event: MouseEvent) => {
    event.preventDefault();
    stageRef.current?.focus();
  };

  const go = useMemoizedFn((step: number) =>
    setIndex((value) => Math.max(0, Math.min(photos.length - 1, value + step))),
  );
  const toggleCurrent = useMemoizedFn((event: KeyboardEvent) => {
    // пробел на кнопке или флажке нажимает их самих
    if (!selection || !photo || isControlTarget(event.target)) return;

    // без этого пробел ещё и прокрутил бы страницу
    event.preventDefault();
    selection.toggle(photo);
  });

  const { run: remove, loading: removing } = useRequest(
    async (target: PhotoType) => onDelete?.(target),
    // текст ошибки уже показан глобальным toast из apiInstance
    { manual: true, onError: () => undefined },
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTypingTarget(event.target)) return;

      if (event.key === 'ArrowLeft') go(-1);
      else if (event.key === 'ArrowRight') go(1);
      else if (event.key === ' ') toggleCurrent(event);
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [go, toggleCurrent]);

  // следующее фото — в кэш браузера заранее: листать вперёд можно без ожидания
  useEffect(() => {
    if (!nextId) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getFileBlob(`${filesPath}/${nextId}`, controller.signal, { skipErrorToast: true }).catch(
        () => undefined,
      );
    }, PREFETCH_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filesPath, nextId]);

  if (!photo) return <Empty description={emptyText} />;

  return (
    <Flex vertical gap="middle">
      <Flex
        ref={stageRef}
        tabIndex={-1}
        align="center"
        justify="center"
        style={{
          outline: 'none',
          position: 'relative',
          height: STAGE_HEIGHT,
          minHeight: 280,
          overflow: 'hidden',
          background: token.colorFillQuaternary,
          borderRadius: token.borderRadiusLG,
        }}
      >
        {url ? (
          <Image src={url} alt={photo.name} styles={IMAGE_STYLES} />
        ) : failed ? (
          <Typography.Text type="secondary">Не удалось загрузить фото</Typography.Text>
        ) : (
          <Spin />
        )}
        <Button
          shape="circle"
          size="large"
          icon={<LeftOutlined />}
          aria-label="Предыдущее фото"
          disabled={current === 0}
          style={navButtonStyle('left')}
          onMouseDown={focusStage}
          onClick={() => go(-1)}
        />
        <Button
          shape="circle"
          size="large"
          icon={<RightOutlined />}
          aria-label="Следующее фото"
          disabled={current === photos.length - 1}
          style={navButtonStyle('right')}
          onMouseDown={focusStage}
          onClick={() => go(1)}
        />
      </Flex>

      <Flex justify="space-between" align="center" wrap gap="small">
        <Flex vertical style={{ minWidth: 0, flex: 1 }}>
          <Typography.Text strong ellipsis={{ tooltip: photo.name }}>
            {photo.name}
          </Typography.Text>
          <Typography.Text type="secondary">{formatBytes(photo.size)}</Typography.Text>
        </Flex>
        {selection ? (
          <Tooltip title="Пробел">
            <Checkbox
              checked={selection.isSelected(photo)}
              onChange={() => selection.toggle(photo)}
            >
              Отобрать
            </Checkbox>
          </Tooltip>
        ) : null}
        {onEdit ? (
          <Tooltip title={editDisabledReason ?? 'Поправить точечно: правка ляжет рядом с ним'}>
            <Button
              icon={<HighlightOutlined />}
              disabled={Boolean(editDisabledReason)}
              onClick={() => onEdit(photo)}
            >
              Править
            </Button>
          </Tooltip>
        ) : null}
        {onDelete ? (
          // своё подтверждение у каждого фото: пролистали — открытое закрывается и чужое не удалит
          <Popconfirm
            key={photo.id}
            title={`Удалить «${photo.name}»?`}
            description="Файл удалится с сервера безвозвратно"
            okText="Удалить"
            okButtonProps={{ danger: true }}
            onConfirm={() => remove(photo)}
          >
            <Button danger icon={<DeleteOutlined />} loading={removing}>
              Удалить фото
            </Button>
          </Popconfirm>
        ) : null}
        <Pagination
          simple
          current={current + 1}
          pageSize={1}
          total={photos.length}
          showSizeChanger={false}
          onChange={(page) => setIndex(page - 1)}
        />
      </Flex>
    </Flex>
  );
};
