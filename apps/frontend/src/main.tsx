import 'antd/dist/reset.css';
import '~/configs/dayjs';
import { App as AntdApp, ConfigProvider } from 'antd';
import ruRU from 'antd/locale/ru_RU';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AntdStaticHolder } from '~/components/AntdStaticHolder';
import { useAuthStore } from '~/pages/(auth)/_store';
import { routes } from '~/router/routes';
import { theme } from '~/theme';

// Сессию проверяем один раз на загрузку приложения и до первого рендера:
// запрос /api/auth/me идёт параллельно с загрузкой чанков роутов, без водопада.
void useAuthStore.getState().restore();

const router = createBrowserRouter(routes);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider locale={ruRU} theme={theme}>
      <AntdApp>
        <AntdStaticHolder />
        <RouterProvider router={router} />
      </AntdApp>
    </ConfigProvider>
  </StrictMode>,
);
