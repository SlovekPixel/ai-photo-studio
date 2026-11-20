import CopyOutlined from '@ant-design/icons/es/icons/CopyOutlined';
import DownloadOutlined from '@ant-design/icons/es/icons/DownloadOutlined';
import EyeInvisibleOutlined from '@ant-design/icons/es/icons/EyeInvisibleOutlined';
import EyeOutlined from '@ant-design/icons/es/icons/EyeOutlined';
import ExportOutlined from '@ant-design/icons/es/icons/ExportOutlined';
import RedoOutlined from '@ant-design/icons/es/icons/RedoOutlined';
import { useRequest } from 'ahooks';
import { App, Button, Flex, Input, Modal, Spin, Tooltip, Typography } from 'antd';
import {
  GENERATION_INPUT_TITLES,
  GENERATION_PROMPT_WORKFLOWS,
  GENERATION_WORKFLOW_TITLES,
  PROMPT_MAX_LENGTH,
} from 'constants/generations';
import { type ReactNode, useState } from 'react';
import styled from 'styled-components';
import { LazyPhoto } from '~/components/photos/LazyPhoto';
import { saveBlob } from '~/helpers/saveBlob';
import { Link } from '~/router/router';
import { getFileBlob } from '../_api';
import { jobTitleOf, toResultPath, toSourcePath } from '../_helpers/jobResults';
import { loadFileQuietly } from '../_helpers/loadFileQuietly';
import { type FeedTileType, promptOf, rerunBlockOf } from '../_helpers/resultsFeed';

interface ResultDetailsModalProps {
  /** Чья задача открыта; null — окно закрыто. */
  tile: FeedTileType | null;
  onClose: () => void;
  /** Перегенерировать эту задачу с промптом из окна. Ошибка — исключением: окно остаётся. */
  onRerun: (tile: FeedTileType, prompt: string) => Promise<void>;
}

// вход и результат одной строкой — каждое фото целиком, вместе с промптом и кнопками окно влезает в экран
const PHOTO_MAX_HEIGHT = '34vh';

/** Входы и результат друг за другом в одну строку, все одного размера. */
const PhotoRow = styled.div<{ $count: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $count }) => $count}, minmax(0, 1fr));
  gap: 12px;
  align-items: start;
`;

const Caption = ({ children, strong }: { children: ReactNode; strong?: boolean }) => (
  <Typography.Text
    type={strong ? undefined : 'secondary'}
    strong={strong}
    ellipsis={{ tooltip: children }}
    style={{ fontSize: 12 }}
  >
    {children}
  </Typography.Text>
);

/** Почему результата нет: упала, ждёт, удалён. */
const NoResult = ({ tile }: { tile: FeedTileType }) => {
  const { item, kind } = tile;
  if (kind === 'active')
    return (
      <Flex vertical align="center" gap="small">
        <Spin />
        <Typography.Text type="secondary">В работе</Typography.Text>
      </Flex>
    );
  if (kind === 'pending') return <Typography.Text type="secondary">В очереди</Typography.Text>;
  if (kind === 'failed' && item.error)
    return (
      <Flex vertical gap={4}>
        <Typography.Text type="danger">{item.error.message}</Typography.Text>
        {item.error.details ? (
          <Typography.Text type="secondary" style={{ whiteSpace: 'pre-wrap' }}>
            {item.error.details}
          </Typography.Text>
        ) : null}
      </Flex>
    );
  if (kind === 'deleted')
    return <Typography.Text type="secondary">Результат удалён</Typography.Text>;
  if (kind === 'skipped') return <Typography.Text type="secondary">Не запускалась</Typography.Text>;

  return <Typography.Text type="secondary">Результат не записан</Typography.Text>;
};

/** Содержимое окна — своё у каждой задачи: промпт правится заново. */
const Details = ({
  tile,
  onRerun,
}: {
  tile: FeedTileType;
  onRerun: ResultDetailsModalProps['onRerun'];
}) => {
  const { message } = App.useApp();
  const { job, item, index, fileId } = tile;
  const hasPrompt = GENERATION_PROMPT_WORKFLOWS.includes(job.workflow);
  const [prompt, setPrompt] = useState(promptOf(tile));
  // промпт длинный — по умолчанию скрыт, чтобы окно было про фото; скопировать можно и скрытый
  const [promptHidden, setPromptHidden] = useState(true);
  const block = rerunBlockOf([tile]) ?? (prompt.trim() ? null : 'Введите промпт');

  const rerun = useRequest(() => onRerun(tile, prompt.trim()), {
    manual: true,
    // текст ошибки уже показан глобальным toast из apiInstance
    onError: () => undefined,
  });
  const download = useRequest(
    async () => {
      const blob = await getFileBlob(toResultPath(job, fileId!), new AbortController().signal);
      saveBlob(blob, item.result!.name.split('/').at(-1)!);
    },
    { manual: true, onError: () => undefined },
  );

  const copyPrompt = async () => {
    await navigator.clipboard.writeText(prompt);
    void message.success('Промпт скопирован');
  };

  return (
    <Flex vertical gap="middle">
      <Typography.Text type="secondary">
        {GENERATION_WORKFLOW_TITLES[job.workflow]} · задача {index + 1}: {item.label}
      </Typography.Text>

      <PhotoRow $count={item.sources.length + 1}>
        {item.sources.map((source) => {
          const title =
            source.kind === 'photo' ? source.name : GENERATION_INPUT_TITLES[source.field];

          return (
            <Flex
              key={source.kind === 'photo' ? source.photoId : source.field}
              vertical
              gap={4}
              role="region"
              aria-label={`Вход: ${title}`}
              style={{ minWidth: 0 }}
            >
              <LazyPhoto
                path={toSourcePath(job.id, source)}
                alt={title}
                loadFile={loadFileQuietly}
                maxHeight={PHOTO_MAX_HEIGHT}
                failedText="Фото удалено"
              />
              <Caption>{title}</Caption>
            </Flex>
          );
        })}
        <Flex vertical gap={4} role="region" aria-label="Результат" style={{ minWidth: 0 }}>
          <LazyPhoto
            path={fileId ? toResultPath(job, fileId) : null}
            alt={`Результат: ${item.label}`}
            loadFile={loadFileQuietly}
            maxHeight={PHOTO_MAX_HEIGHT}
            placeholder={<NoResult tile={tile} />}
          />
          <Caption strong>Результат</Caption>
        </Flex>
      </PhotoRow>

      {hasPrompt ? (
        <Flex vertical gap="small">
          <Flex justify="space-between" align="center" wrap gap="small">
            <Typography.Text strong>Промпт</Typography.Text>
            <Flex gap="small">
              <Button size="small" icon={<CopyOutlined />} onClick={copyPrompt}>
                Копировать
              </Button>
              <Button
                size="small"
                icon={promptHidden ? <EyeOutlined /> : <EyeInvisibleOutlined />}
                onClick={() => setPromptHidden(!promptHidden)}
              >
                {promptHidden ? 'Показать' : 'Скрыть'}
              </Button>
            </Flex>
          </Flex>
          {promptHidden ? null : (
            <Input.TextArea
              aria-label="Промпт"
              value={prompt}
              maxLength={PROMPT_MAX_LENGTH}
              autoSize={{ minRows: 3, maxRows: 12 }}
              disabled={rerun.loading}
              onChange={(event) => setPrompt(event.target.value)}
            />
          )}
        </Flex>
      ) : null}

      <Flex vertical gap="small">
        {hasPrompt ? (
          <Tooltip title={block}>
            <Button
              type="primary"
              block
              icon={<RedoOutlined />}
              disabled={block !== null}
              loading={rerun.loading}
              onClick={rerun.run}
            >
              Отправить на перегенерацию
            </Button>
          </Tooltip>
        ) : null}
        <Flex gap="small">
          <Button
            block
            icon={<DownloadOutlined />}
            disabled={!fileId}
            loading={download.loading}
            onClick={download.run}
          >
            Скачать фото
          </Button>
          <Link to="/generations/history/:id" params={{ id: job.id }} style={{ flex: 1 }}>
            <Button block icon={<ExportOutlined />}>
              Открыть генерацию
            </Button>
          </Link>
        </Flex>
      </Flex>
    </Flex>
  );
};

/**
 * Одна задача ленты поверх страницы: вход, промпт и результат. Промпт можно скопировать, скрыть или
 * поправить и отправить задачу на перегенерацию; результат — скачать; генерацию — открыть в истории.
 */
export const ResultDetailsModal = ({ tile, onClose, onRerun }: ResultDetailsModalProps) => (
  <Modal
    title={tile ? jobTitleOf(tile.job) : null}
    open={tile !== null}
    footer={null}
    width="min(1100px, 96vw)"
    onCancel={onClose}
    destroyOnHidden
  >
    {tile ? <Details key={tile.id} tile={tile} onRerun={onRerun} /> : null}
  </Modal>
);
