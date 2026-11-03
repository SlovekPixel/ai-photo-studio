import DatabaseOutlined from '@ant-design/icons/es/icons/DatabaseOutlined';
import { Flex, Grid, Progress, Tooltip, Typography } from 'antd';
import { formatBytes } from '~/helpers/formatBytes';
import {
  getStorageLevel,
  getStoragePercent,
  STORAGE_LEVEL_HINTS,
  type StorageLevelType,
} from '~/helpers/storageUsage';
import { useStorageLevelColor } from '~/hooks/useStorageLevelColor';
import { useStorageUsage } from './hooks/useStorageUsage';
import { MeterLink } from './styled';

const TEXT_TYPES = {
  normal: 'secondary',
  warning: 'warning',
  critical: 'danger',
} as const satisfies Record<StorageLevelType, 'secondary' | 'warning' | 'danger'>;

/**
 * Сколько места заняли фото наборов и файлы генераций из общего лимита — в шапке, чтобы переполнение
 * было видно заранее. Ведёт в галерею: там и чистят. На узком экране — только шкала, числа — в подсказке.
 */
export const StorageMeter = () => {
  const usage = useStorageUsage();
  const screens = Grid.useBreakpoint();
  const level = usage ? getStorageLevel(usage) : 'normal';
  const color = useStorageLevelColor(level);

  if (!usage) return null;

  const counted = `${formatBytes(usage.usedBytes)} из ${formatBytes(usage.limitBytes)}`;
  const free = formatBytes(Math.max(0, usage.limitBytes - usage.usedBytes));
  const hint = STORAGE_LEVEL_HINTS[level];

  return (
    <Tooltip
      title={
        <>
          Фото наборов и результаты генераций: занято {counted}, свободно {free}
          {hint ? <div>{hint}</div> : null}
        </>
      }
    >
      <MeterLink
        to="/gallery"
        aria-label={`Место в хранилище: занято ${counted}${hint ? `. ${hint}` : ''}`}
      >
        <Flex vertical gap={2}>
          {screens.sm ? (
            <Typography.Text
              type={TEXT_TYPES[level]}
              style={{ fontSize: 12, whiteSpace: 'nowrap' }}
            >
              <DatabaseOutlined /> {counted}
            </Typography.Text>
          ) : null}
          <Progress
            percent={getStoragePercent(usage)}
            showInfo={false}
            size="small"
            strokeColor={color}
            style={{ margin: 0 }}
          />
        </Flex>
      </MeterLink>
    </Tooltip>
  );
};
