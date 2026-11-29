import { Divider, Empty, Flex, Spin, Typography } from 'antd';
import { Fragment, type ReactNode } from 'react';
import styled from 'styled-components';
import type { GenerationJobType } from 'types/generations';
import { LazyPhoto } from '~/components/photos/LazyPhoto';
import { ShowMore } from '~/components/photos/ShowMore';
import type { PhotoSelectionType } from '~/hooks/usePhotoSelection';
import { useShownCount } from '~/hooks/useShownCount';
import { Link } from '~/router/router';
import { jobTitleOf, toResultPath, upscaleResultLocation } from '../_helpers/jobResults';
import { loadFileQuietly } from '../_helpers/loadFileQuietly';
import { type FeedTileType, isTileSelectable } from '../_helpers/resultsFeed';

interface ResultsStripProps {
  jobs: GenerationJobType[];
  tiles: FeedTileType[];
  loading: boolean;
  selection: PhotoSelectionType<FeedTileType>;
  /** Клик по плитке — окно с входом, промптом и результатом задачи. */
  onOpen: (tile: FeedTileType) => void;
}

// у генерации бывают тысячи задач: плитки дорисовываются по мере прокрутки
const TILES_PAGE_SIZE = 60;

const Tiles = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
  gap: 8px;
`;

const Small = ({ children, type }: { children: ReactNode; type?: 'secondary' | 'danger' }) => (
  <Typography.Text type={type ?? 'secondary'} style={{ fontSize: 12 }}>
    {children}
  </Typography.Text>
);

/** Что вместо результата: идёт, ждёт, упала, удалён. */
const TilePlaceholder = ({ tile }: { tile: FeedTileType }) => {
  switch (tile.kind) {
    case 'active':
      return (
        <Flex vertical align="center" gap={4}>
          <Spin size="small" />
          <Small>В работе</Small>
        </Flex>
      );
    case 'pending':
      return <Small>В очереди</Small>;
    case 'failed':
      return <Small type="danger">Ошибка</Small>;
    case 'deleted':
      return <Small>Удалён</Small>;
    case 'skipped':
      return <Small>Не запущена</Small>;
    default:
      return <Small>Нет файла</Small>;
  }
};

/**
 * Результаты последних генераций — маленькими плитками друг за другом, генерации разделены тонкой линией.
 * Галочка выбирает (готовое и неудавшееся), клик открывает задачу; идущие задачи — «В работе».
 */
export const ResultsStrip = ({ jobs, tiles, loading, selection, onOpen }: ResultsStripProps) => {
  const { shown, showMore } = useShownCount(TILES_PAGE_SIZE);
  const visible = tiles.slice(0, shown);

  if (tiles.length === 0)
    return loading ? (
      <Flex justify="center">
        <Spin />
      </Flex>
    ) : (
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Генераций пока не было" />
    );

  return (
    <Flex vertical>
      {jobs.map((job, jobIndex) => {
        const jobTiles = visible.filter((tile) => tile.job.id === job.id);
        if (jobTiles.length === 0) return null;

        return (
          <Fragment key={job.id}>
            <Divider
              plain
              titlePlacement="start"
              style={{ margin: jobIndex === 0 ? '0 0 8px' : '12px 0 8px', fontSize: 12 }}
            >
              {job.workflow === 'seedvr2-upscale' ? (
                <Link to={upscaleResultLocation(job.id)}>{jobTitleOf(job)}</Link>
              ) : (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {jobTitleOf(job)}
                </Typography.Text>
              )}
            </Divider>
            <Tiles role="group" aria-label={jobTitleOf(job)}>
              {jobTiles.map((tile) => (
                <LazyPhoto
                  key={tile.id}
                  path={tile.fileId ? toResultPath(tile.job, tile.fileId) : null}
                  alt={tile.item.label}
                  loadFile={loadFileQuietly}
                  placeholder={<TilePlaceholder tile={tile} />}
                  failedText="—"
                  compact
                  onOpen={() => onOpen(tile)}
                  selection={
                    isTileSelectable(tile)
                      ? {
                          selected: selection.isSelected(tile),
                          active: selection.active,
                          label: `Выбрать «${tile.item.label}»`,
                          onToggle: () => selection.toggle(tile),
                        }
                      : undefined
                  }
                />
              ))}
            </Tiles>
          </Fragment>
        );
      })}
      {shown < tiles.length ? <ShowMore key={shown} onShow={showMore} /> : null}
    </Flex>
  );
};
