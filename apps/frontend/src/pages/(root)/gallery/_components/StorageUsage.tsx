import { Flex, Progress, Typography } from 'antd';
import type { StorageUsageType } from 'types/gallery';
import { formatBytes } from '~/helpers/formatBytes';
import { getStorageLevel, getStoragePercent, STORAGE_LEVEL_HINTS } from '~/helpers/storageUsage';
import { useStorageLevelColor } from '~/hooks/useStorageLevelColor';

/** Сколько места заняли все наборы вместе — фото и результаты генераций; почти полное подсвечивается заранее. */
export const StorageUsage = ({ usage }: { usage: StorageUsageType }) => {
  const level = getStorageLevel(usage);
  const color = useStorageLevelColor(level);
  const hint = STORAGE_LEVEL_HINTS[level];

  return (
    <Flex vertical gap={4} role="group" aria-label="Место в хранилище">
      <Typography.Text type="secondary">
        Занято {formatBytes(usage.usedBytes)} из {formatBytes(usage.limitBytes)} на все наборы
      </Typography.Text>
      <Progress
        percent={getStoragePercent(usage)}
        showInfo={false}
        size="small"
        strokeColor={color}
      />
      {hint ? (
        <Typography.Text type={level === 'critical' ? 'danger' : 'warning'}>{hint}</Typography.Text>
      ) : null}
    </Flex>
  );
};
