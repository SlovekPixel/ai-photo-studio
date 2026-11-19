import ArrowRightOutlined from '@ant-design/icons/es/icons/ArrowRightOutlined';
import { Empty, Flex, Tag, Typography } from 'antd';
import { GENERATION_INPUT_TITLES } from 'constants/generations';
import { useMemo } from 'react';
import styled from 'styled-components';
import type { GenerationJobType } from 'types/generations';
import { LazyPhoto } from '~/components/photos/LazyPhoto';
import { SelectionBar } from '~/components/photos/SelectionBar';
import { ShowMore } from '~/components/photos/ShowMore';
import { usePhotoSelection } from '~/hooks/usePhotoSelection';
import { useRunArchiveDownload } from '~/hooks/useRunArchiveDownload';
import { useShownCount } from '~/hooks/useShownCount';
import { createRunArchiveTicket } from '../../_api';
import { ITEM_STATUS_META } from '../../_constants';
import { resultPhotosOf, toResultPath, toSourcePath } from '../../_helpers/jobResults';
import { loadFileQuietly } from '../../_helpers/loadFileQuietly';
import { type NumberedItemType, numberItems } from '../_helpers/historyItems';
import { RerunTaskButton } from './RerunTaskButton';

interface ResultsFeedProps {
  job: GenerationJobType;
  /** Удалить выбранные результаты — автору генерации и администратору. Ошибка — исключением. */
  onDeleteResults?: (fileIds: string[]) => Promise<void>;
  /** Перезапустить задачу с другим промптом — автору закончившейся генерации и администратору. */
  onRerun?: (item: NumberedItemType, prompt: string) => Promise<void>;
}

// у генерации — до тысяч задач: строки дорисовываются по мере прокрутки
const ROWS_PAGE_SIZE = 10;
// пара «вход → результат» целиком помещается на экране
const PHOTO_MAX_HEIGHT = '80vh';
const COLUMN_MAX_WIDTH = 640;

const rowMaxWidth = (inputs: number) => `${(inputs + 1) * COLUMN_MAX_WIDTH}px`;

/** Вход задачи → её результат: фото в строку, стрелка между ними. */
const PairRow = styled.div<{ $inputs: number }>`
  display: grid;
  grid-template-columns: ${({ $inputs }) =>
    $inputs > 0 ? `repeat(${$inputs}, minmax(0, 1fr)) 24px minmax(0, 1fr)` : 'minmax(0, 1fr)'};
  gap: 16px;
  align-items: center;
  max-width: ${({ $inputs }) => rowMaxWidth($inputs)};
`;

const SharedInputs = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 280px));
  gap: 16px;
`;

/** Что вместо результата: удалён, не получился, не запускался или ещё не готов. */
const NoResult = ({ item }: { item: NumberedItemType }) => {
  if (item.result?.deleted)
    return <Typography.Text type="secondary">Результат удалён</Typography.Text>;
  if (item.status === 'failed' && item.error)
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
  if (item.status === 'skipped')
    return <Typography.Text type="secondary">Не запускалась</Typography.Text>;
  if (item.status === 'done')
    return <Typography.Text type="secondary">Результат не записан</Typography.Text>;

  return (
    <Tag color={ITEM_STATUS_META[item.status].color}>{ITEM_STATUS_META[item.status].label}</Tag>
  );
};

/**
 * Вход и результат всех задач сразу, строка за строкой: крупные фото, без стрелок листания и имён файлов.
 * Изображения формы, общие для всех задач, — один раз сверху. Результаты выбираются галочкой —
 * чтобы скачать архивом или удалить.
 */
export const ResultsFeed = ({ job, onDeleteResults, onRerun }: ResultsFeedProps) => {
  const items = useMemo(() => numberItems(job.items), [job.items]);
  const results = useMemo(() => resultPhotosOf(job), [job]);
  const selection = usePhotoSelection(job.id, results);
  const archive = useRunArchiveDownload(createRunArchiveTicket);
  const { shown, showMore } = useShownCount(ROWS_PAGE_SIZE);
  const selectedIds = () => selection.selected.map(({ id }) => id);

  if (items.length === 0) return <Empty description="Задач нет" />;

  return (
    <Flex vertical gap="large">
      {job.inputs.length > 0 ? (
        <SharedInputs>
          {job.inputs.map(({ field }) => (
            <Flex key={field} vertical gap={4}>
              <LazyPhoto
                path={`generations/jobs/${job.id}/inputs/${field}`}
                alt={GENERATION_INPUT_TITLES[field]}
                loadFile={loadFileQuietly}
              />
              <Typography.Text type="secondary">{GENERATION_INPUT_TITLES[field]}</Typography.Text>
            </Flex>
          ))}
        </SharedInputs>
      ) : null}

      {results.length > 0 ? (
        <SelectionBar
          total={results.length}
          selectedCount={selection.selected.length}
          onSelectAll={selection.selectAll}
          onClear={selection.clear}
          onDownload={() => archive.download(job.results.setId, job.results.runId, selectedIds())}
          downloading={archive.downloading}
          onDelete={
            onDeleteResults
              ? async () => {
                  await onDeleteResults(selectedIds());
                  selection.clear();
                }
              : undefined
          }
        />
      ) : null}

      {items.slice(0, shown).map((item) => {
        // фото набора у каждой задачи свои; изображения формы — общие, они сверху
        const photoSources = item.sources.filter(({ kind }) => kind === 'photo');
        const fileId = item.result?.fileId ?? null;
        const prompt = item.prompt ?? job.prompt;

        return (
          <Flex
            key={item.number}
            vertical
            gap="small"
            role="group"
            aria-label={`Задача ${item.number}`}
          >
            <PairRow $inputs={photoSources.length}>
              {photoSources.map((source) => (
                <LazyPhoto
                  key={source.kind === 'photo' ? source.photoId : source.field}
                  path={toSourcePath(job.id, source)}
                  alt={`Вход ${item.number}`}
                  loadFile={loadFileQuietly}
                  maxHeight={PHOTO_MAX_HEIGHT}
                  failedText="Фото удалено вместе с набором"
                />
              ))}
              {photoSources.length > 0 ? (
                <ArrowRightOutlined aria-hidden style={{ fontSize: 20, justifySelf: 'center' }} />
              ) : null}
              <LazyPhoto
                path={fileId ? toResultPath(job, fileId) : null}
                alt={`Результат ${item.number}`}
                loadFile={loadFileQuietly}
                maxHeight={PHOTO_MAX_HEIGHT}
                placeholder={<NoResult item={item} />}
                selection={
                  fileId
                    ? {
                        selected: selection.isSelected({ id: fileId, name: item.label }),
                        active: selection.active,
                        label: `Выбрать результат ${item.number}`,
                        onToggle: () => selection.toggle({ id: fileId, name: item.label }),
                      }
                    : undefined
                }
              />
            </PairRow>
            {onRerun && prompt && item.sources.length > 0 ? (
              <Flex justify="flex-end" style={{ maxWidth: rowMaxWidth(photoSources.length) }}>
                <RerunTaskButton
                  workflow={job.workflow}
                  number={item.number}
                  prompt={prompt}
                  onRerun={(nextPrompt) => onRerun(item, nextPrompt)}
                />
              </Flex>
            ) : null}
          </Flex>
        );
      })}
      {shown < items.length ? <ShowMore key={shown} onShow={showMore} /> : null}
    </Flex>
  );
};
