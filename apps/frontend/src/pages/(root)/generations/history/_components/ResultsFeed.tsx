import ArrowRightOutlined from '@ant-design/icons/es/icons/ArrowRightOutlined';
import { Empty, Flex, Tag, Typography } from 'antd';
import { GENERATION_INPUT_TITLES } from 'constants/generations';
import { useMemo, useState } from 'react';
import styled from 'styled-components';
import type { GenerationJobType } from 'types/generations';
import { LazyPhoto } from '~/components/photos/LazyPhoto';
import { SelectionBar } from '~/components/photos/SelectionBar';
import { ShowMore } from '~/components/photos/ShowMore';
import { usePhotoSelection } from '~/hooks/usePhotoSelection';
import { useRunArchiveDownload } from '~/hooks/useRunArchiveDownload';
import { useShownCount } from '~/hooks/useShownCount';
import { createRunArchiveTicket, getFileBlob } from '../../_api';
import { ResultDetailsModal } from '../../_components/ResultDetailsModal';
import { ITEM_STATUS_META } from '../../_constants';
import { jobTitleOf, toResultPath, toSourcePath } from '../../_helpers/jobResults';
import { loadFileQuietly } from '../../_helpers/loadFileQuietly';
import { toFeedTiles } from '../../_helpers/resultsFeed';
import { type NumberedItemType, numberItems } from '../_helpers/historyItems';
import { RerunTasksButton } from '../../_components/RerunTasksButton';

interface ResultsFeedProps {
  job: GenerationJobType;
  /** Удалить выбранные результаты — автору генерации и администратору. Ошибка — исключением. */
  onDeleteResults?: (fileIds: string[]) => Promise<void>;
  /** Перезапустить выбранные задачи (номера с 0) с другим промптом — автору закончившейся генерации и администратору. */
  onRerun?: (itemIndexes: number[], prompt: string) => Promise<void>;
}

// у генерации — до тысяч задач: строки дорисовываются по мере прокрутки
const ROWS_PAGE_SIZE = 10;
// пара «вход → результат» — небольшими фото: на экране сразу несколько задач
const PHOTO_MAX_HEIGHT = '260px';
const COLUMN_MAX_WIDTH = 200;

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
  grid-template-columns: repeat(auto-fill, minmax(120px, 160px));
  gap: 12px;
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

/** Задача как то, что выбирают галочкой: её номер — ID. */
const toSelectable = (item: NumberedItemType) => ({
  id: String(item.number),
  name: item.label,
  item,
});

/**
 * Вход и результат всех задач сразу, строка за строкой. Клик по результату открывает просмотр.
 * Изображения формы, общие для всех задач, — один раз сверху. Задачи выбираются галочкой — любые, и без
 * результата: перезапустить с новым промптом можно все выбранные, а скачать, выгрузить на Яндекс Диск
 * и удалить — их готовые результаты.
 */
export const ResultsFeed = ({ job, onDeleteResults, onRerun }: ResultsFeedProps) => {
  const tasks = useMemo(() => numberItems(job.items).map(toSelectable), [job.items]);
  const tiles = useMemo(() => toFeedTiles([job]), [job]);
  const [openedIndex, setOpenedIndex] = useState<number | null>(null);
  const selection = usePhotoSelection(job.id, tasks);
  const archive = useRunArchiveDownload(createRunArchiveTicket, getFileBlob);
  const { shown, showMore } = useShownCount(ROWS_PAGE_SIZE);
  const selectedResults = selection.selected.flatMap(({ item: { result } }) =>
    result?.fileId && !result.deleted
      ? [{ id: result.fileId, name: result.name, path: toResultPath(job, result.fileId) }]
      : [],
  );
  const selectedFileIds = selectedResults.map(({ id }) => id);
  const selectedIndexes = selection.selected.map(({ item }) => item.number - 1);
  // промпт, с которого начнётся правка: общий у генерации или свой у первой выбранной задачи воронки
  const rerunPrompt = job.prompt ?? selection.selected[0]?.item.prompt ?? '';

  if (tasks.length === 0) return <Empty description="Задач нет" />;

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

      <SelectionBar
        total={tasks.length}
        selectedCount={selection.selected.length}
        onSelectAll={selection.selectAll}
        onClear={selection.clear}
        actions={
          onRerun ? (
            <RerunTasksButton
              // окно собирается заново при каждом открытии: промпт в нём — выбранных сейчас задач
              count={selectedIndexes.length}
              prompt={rerunPrompt}
              disabled={selectedIndexes.length === 0}
              onRerun={(prompt) => onRerun(selectedIndexes, prompt)}
            />
          ) : null
        }
        onDownload={() => archive.download(job.results.setId, job.results.runId, selectedResults)}
        downloadDisabled={selectedFileIds.length === 0}
        downloading={archive.downloading}
        diskUpload={{
          setId: job.results.setId,
          runId: job.results.runId,
          fileIds: selectedFileIds,
          defaultFolder: jobTitleOf(job),
        }}
        onDelete={
          onDeleteResults
            ? async () => {
                await onDeleteResults(selectedFileIds);
                selection.clear();
              }
            : undefined
        }
        deleteCount={selectedFileIds.length}
      />

      {tasks.slice(0, shown).map((task) => {
        const { item } = task;
        // фото набора у каждой задачи свои; изображения формы — общие, они сверху
        const photoSources = item.sources.filter(({ kind }) => kind === 'photo');
        const fileId = item.result?.fileId ?? null;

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
                onOpen={
                  fileId && !selection.active ? () => setOpenedIndex(item.number - 1) : undefined
                }
                selection={{
                  selected: selection.isSelected(task),
                  active: selection.active,
                  label: `Выбрать задачу ${item.number}`,
                  onToggle: () => selection.toggle(task),
                }}
              />
            </PairRow>
          </Flex>
        );
      })}
      {shown < tasks.length ? <ShowMore key={shown} onShow={showMore} /> : null}
      <ResultDetailsModal
        tile={openedIndex === null ? null : (tiles[openedIndex] ?? null)}
        tiles={tiles}
        onNavigate={({ index }) => setOpenedIndex(index)}
        onClose={() => setOpenedIndex(null)}
        onRerun={onRerun ? (tile, prompt) => onRerun([tile.index], prompt) : undefined}
        showJobLink={false}
      />
    </Flex>
  );
};
