import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import DownloadOutlined from '@ant-design/icons/es/icons/DownloadOutlined';
import { Button, Collapse, Empty, Flex, Popconfirm, Space, Spin, theme, Typography } from 'antd';
import dayjs from 'dayjs';
import type { ReactNode } from 'react';
import styled from 'styled-components';
import type { LogoRunType } from 'types/logo-overlay';
import { formatBytes } from '~/helpers/formatBytes';
import { DATE_TIME_FORMAT } from '../_constants';

interface LogoRunsListProps {
  /** undefined — список ещё грузится. */
  runs: LogoRunType[] | undefined;
  /** Раскрытый запуск. */
  openId: string | null;
  /** Администратор видит запуски всех — с автором. */
  showOwner: boolean;
  /** Идёт обработка в этот запуск — удалить его нельзя. */
  busyId: string | null;
  /** Чей архив сейчас готовится к скачиванию. */
  downloadingId: string | null;
  /** Раскрыть запуск или свернуть раскрытый. */
  onToggle: (run: LogoRunType) => void;
  onDownload: (run: LogoRunType) => void;
  onDelete: (run: LogoRunType) => Promise<void>;
  /** Фото раскрытого запуска. */
  renderPhotos: (run: LogoRunType) => ReactNode;
}

// у каждой строки — своя чёткая рамка, при наведении она подсвечивается: видно, что строка раскрывается
const RunPanel = styled(Collapse)<{ $border: string; $hoverBorder: string }>`
  && {
    border-color: ${({ $border }) => $border};
    transition: border-color 0.2s;
  }

  &&:hover {
    border-color: ${({ $hoverBorder }) => $hoverBorder};
  }
`;

const describeRun = (run: LogoRunType, showOwner: boolean) =>
  [
    showOwner ? run.ownerLogin : null,
    dayjs(run.createdAt).format(DATE_TIME_FORMAT),
    `${run.filesCount} фото`,
    formatBytes(run.totalBytes),
  ]
    .filter(Boolean)
    .join(' · ');

/** «Результаты»: каждый запуск — строка в рамке, клик раскрывает его фото прямо под ней. */
export const LogoRunsList = ({
  runs,
  openId,
  showOwner,
  busyId,
  downloadingId,
  onToggle,
  onDownload,
  onDelete,
  renderPhotos,
}: LogoRunsListProps) => {
  const { token } = theme.useToken();

  if (!runs)
    return (
      <Flex justify="center">
        <Spin />
      </Flex>
    );
  if (runs.length === 0) return <Empty description="Результатов пока нет" />;

  return (
    <Flex vertical gap="small">
      {runs.map((run) => {
        const open = run.id === openId;

        return (
          <article key={run.id} aria-label={run.name}>
            <RunPanel
              size="small"
              activeKey={open ? [run.id] : []}
              onChange={() => onToggle(run)}
              $border={open ? token.colorPrimaryBorder : token.colorBorder}
              $hoverBorder={token.colorPrimaryBorderHover}
              items={[
                {
                  key: run.id,
                  label: (
                    <Flex wrap gap="small" align="baseline">
                      <Typography.Text strong>{run.name}</Typography.Text>
                      <Typography.Text type="secondary">
                        {describeRun(run, showOwner)}
                      </Typography.Text>
                    </Flex>
                  ),
                  extra: (
                    // кнопки не раскрывают строку
                    <Space size="small" onClick={(event) => event.stopPropagation()}>
                      <Button
                        size="small"
                        icon={<DownloadOutlined />}
                        disabled={run.filesCount === 0}
                        loading={run.id === downloadingId}
                        onClick={() => onDownload(run)}
                      >
                        Скачать архив
                      </Button>
                      <Popconfirm
                        title={`Удалить «${run.name}»?`}
                        okText="Удалить"
                        cancelText="Отмена"
                        okButtonProps={{ danger: true }}
                        // текст ошибки уже показан глобальным toast из apiInstance
                        onConfirm={() => onDelete(run).catch(() => undefined)}
                      >
                        <Button
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          disabled={run.id === busyId}
                          aria-label={`Удалить «${run.name}»`}
                        />
                      </Popconfirm>
                    </Space>
                  ),
                  children: open ? renderPhotos(run) : null,
                },
              ]}
            />
          </article>
        );
      })}
    </Flex>
  );
};
