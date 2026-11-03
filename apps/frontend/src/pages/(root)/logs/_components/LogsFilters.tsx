import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import { useDebounceFn } from 'ahooks';
import { Button, DatePicker, Flex, Input, Select } from 'antd';
import type { Dayjs } from 'dayjs';
import type { LogLevelType } from 'types/logs';
import { LEVEL_OPTIONS, PERIOD_FORMAT, PERIOD_PRESETS, SEARCH_DEBOUNCE_MS } from '../_constants';
import type { LogsFiltersType } from '../_hooks/useLogs';

interface LogsFiltersProps {
  loading: boolean;
  onChange: (filters: Partial<LogsFiltersType>) => void;
  onRefresh: () => void;
}

const toSearch = (value: string) => value.trim() || undefined;

export const LogsFilters = ({ loading, onChange, onRefresh }: LogsFiltersProps) => {
  // поиск на лету, но без запроса на каждую букву
  const { run: searchWhileTyping, cancel: cancelSearch } = useDebounceFn(
    (value: string) => onChange({ search: toSearch(value) }),
    { wait: SEARCH_DEBOUNCE_MS },
  );

  const handleSearch = (value: string) => {
    cancelSearch();
    onChange({ search: toSearch(value) });
  };

  const handlePeriodChange = (period: [Dayjs | null, Dayjs | null] | null) =>
    onChange({ from: period?.[0]?.toISOString(), to: period?.[1]?.toISOString() });

  return (
    <Flex wrap gap="small" style={{ marginBottom: 16 }}>
      <Input.Search
        allowClear
        placeholder="Поиск: путь, комментарий, статус…"
        aria-label="Поиск по журналу"
        style={{ width: 320 }}
        onChange={(event) => searchWhileTyping(event.target.value)}
        onSearch={handleSearch}
      />
      <DatePicker.RangePicker
        showTime={{ format: 'HH:mm' }}
        format={PERIOD_FORMAT}
        placeholder={['С', 'До']}
        allowEmpty={[true, true]}
        presets={PERIOD_PRESETS}
        onChange={handlePeriodChange}
      />
      <Select<LogLevelType>
        allowClear
        placeholder="Уровень"
        aria-label="Уровень"
        options={LEVEL_OPTIONS}
        style={{ width: 140 }}
        onChange={(level) => onChange({ level })}
      />
      <Button icon={<ReloadOutlined />} loading={loading} onClick={onRefresh}>
        Обновить
      </Button>
    </Flex>
  );
};
