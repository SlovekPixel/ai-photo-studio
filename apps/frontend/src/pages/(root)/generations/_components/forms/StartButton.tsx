import PlayCircleOutlined from '@ant-design/icons/es/icons/PlayCircleOutlined';
import { Button } from 'antd';
import type { ReactNode } from 'react';

/** Кнопка запуска внизу формы. */
export const StartButton = ({ loading, children }: { loading: boolean; children: ReactNode }) => (
  <Button type="primary" htmlType="submit" icon={<PlayCircleOutlined />} loading={loading} block>
    {children}
  </Button>
);
