import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import { Button, Flex, Select, Switch, Typography } from 'antd';
import type { GenerationWorkflowName } from 'constants/generations';
import type { GenerationJobStatusType } from 'types/generations';
import { STATUS_OPTIONS, WORKFLOW_OPTIONS } from '../_constants';
import type { HistoryFiltersType } from '../_hooks/useGenerationsHistory';

interface HistoryFiltersProps {
  filters: HistoryFiltersType;
  loading: boolean;
  onChange: (filters: Partial<HistoryFiltersType>) => void;
  onRefresh: () => void;
}

export const HistoryFilters = ({ filters, loading, onChange, onRefresh }: HistoryFiltersProps) => (
  <Flex wrap gap="middle" align="center" style={{ marginBottom: 16 }}>
    <Select<GenerationWorkflowName>
      allowClear
      placeholder="Все сценарии"
      aria-label="Сценарий"
      options={WORKFLOW_OPTIONS}
      value={filters.workflow}
      style={{ width: 220 }}
      onChange={(workflow) => onChange({ workflow })}
    />
    <Select<GenerationJobStatusType>
      allowClear
      placeholder="Любой статус"
      aria-label="Статус"
      options={STATUS_OPTIONS}
      value={filters.status}
      style={{ width: 200 }}
      onChange={(status) => onChange({ status })}
    />
    <Flex align="center" gap="small">
      <Switch
        id="history-mine"
        checked={Boolean(filters.mine)}
        onChange={(mine) => onChange({ mine: mine || undefined })}
      />
      <Typography.Text>
        <label htmlFor="history-mine">Только мои</label>
      </Typography.Text>
    </Flex>
    <Button icon={<ReloadOutlined />} loading={loading} onClick={onRefresh}>
      Обновить
    </Button>
  </Flex>
);
