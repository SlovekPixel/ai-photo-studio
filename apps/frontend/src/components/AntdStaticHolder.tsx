import { App } from 'antd';
import { useEffect } from 'react';
import { setNotificationApi } from '~/helpers/notify';

export const AntdStaticHolder = () => {
  const { notification } = App.useApp();

  useEffect(() => {
    setNotificationApi(notification);
  }, [notification]);

  return null;
};
