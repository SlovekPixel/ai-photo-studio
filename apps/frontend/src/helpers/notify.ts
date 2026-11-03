import type { App } from 'antd';

type NotificationApi = ReturnType<typeof App.useApp>['notification'];

let notificationApi: NotificationApi | null = null;

/** Регистрирует notification из antd <App/>, чтобы код вне React (apiInstance, сторы) показывал toast с темой и локалью. */
export const setNotificationApi = (api: NotificationApi) => {
  notificationApi = api;
};

export const notifyError = (title: string, description?: string) => {
  notificationApi?.error({ title, description });
};

export const notifyWarning = (title: string, description?: string) => {
  notificationApi?.warning({ title, description });
};
