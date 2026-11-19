import { Flex, Listy, Spin, Tag, theme, Typography } from 'antd';
import { GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import dayjs from 'dayjs';
import type { GenerationJobSummaryType } from 'types/generations';
import { DATE_TIME_FORMAT, JOB_STATUS_META } from '../_constants';
import { jobTitleOf } from '../_helpers/jobResults';

interface JobsListProps {
  jobs: GenerationJobSummaryType[];
  loading: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** Свои последние генерации — по названию; выбранная показывается в «Ходе генерации», её результаты — в окне. */
export const JobsList = ({ jobs, loading, selectedId, onSelect }: JobsListProps) => {
  const { token } = theme.useToken();

  return (
    <Spin spinning={loading}>
      {jobs.length === 0 ? (
        <Typography.Text type="secondary">Генераций пока не было</Typography.Text>
      ) : (
        <Listy<GenerationJobSummaryType>
          items={jobs}
          rowKey="id"
          itemRender={(job) => {
            const selected = job.id === selectedId;
            const { done, failed, total } = job.counts;
            const createdAt = dayjs(job.createdAt).format(DATE_TIME_FORMAT);

            return (
              <Flex
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                aria-label={`${jobTitleOf(job)}, ${createdAt}`}
                justify="space-between"
                align="center"
                gap="small"
                wrap
                onClick={() => onSelect(job.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') onSelect(job.id);
                }}
                style={{
                  cursor: 'pointer',
                  padding: '8px 12px',
                  borderRadius: token.borderRadius,
                  background: selected ? token.controlItemBgActive : undefined,
                }}
              >
                <Flex vertical style={{ minWidth: 0 }}>
                  <Typography.Text strong ellipsis={{ tooltip: jobTitleOf(job) }}>
                    {jobTitleOf(job)}
                  </Typography.Text>
                  <Typography.Text type="secondary">
                    {job.name
                      ? `${GENERATION_WORKFLOW_TITLES[job.workflow]} · ${createdAt}`
                      : createdAt}
                  </Typography.Text>
                </Flex>
                <Flex align="center" gap="small">
                  <Typography.Text type="secondary">
                    готово {done} из {total}
                    {failed > 0 ? `, ошибок ${failed}` : ''}
                  </Typography.Text>
                  <Tag color={JOB_STATUS_META[job.status].color}>
                    {JOB_STATUS_META[job.status].label}
                    {job.status === 'queued' && job.queuePosition !== null
                      ? ` · ${job.queuePosition}`
                      : ''}
                  </Tag>
                </Flex>
              </Flex>
            );
          }}
        />
      )}
    </Spin>
  );
};
