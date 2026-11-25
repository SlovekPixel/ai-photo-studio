import LogoutOutlined from '@ant-design/icons/es/icons/LogoutOutlined';
import MenuOutlined from '@ant-design/icons/es/icons/MenuOutlined';
import UserOutlined from '@ant-design/icons/es/icons/UserOutlined';
import { useLocalStorageState, useRequest } from 'ahooks';
import { Button, Layout, Space, Typography } from 'antd';
import { useMemo } from 'react';
import { Outlet } from 'react-router';
import { DiskUploadsTracker } from '~/components/yandex-disk/DiskUploadsTracker';
import { useIsAdmin } from '~/hooks/useIsAdmin';
import { useAuthStore } from '~/pages/(auth)/_store';
import { MENU_ITEMS } from '~/pages/(root)/_constants/menuItems';
import { filterMenuItems } from './helpers/menuItems';
import { SideMenu } from './SideMenu';
import { StorageMeter } from './StorageMeter';
import { Content, Header, HeaderStart, LogoLink, Root } from './styled';

// версия в ключе: при смене формата значения старое просто игнорируется
const MENU_OPEN_STORAGE_KEY = 'ai-photo-studio:side-menu-open:v1';
// название группы «Генерация изображений» со стрелкой влезает целиком
const SIDER_WIDTH = 264;
// Sider без styled(): styled-components перехватывает проп `theme`, и antd не получил бы theme="light"
const SIDER_STYLE = { borderRight: '1px solid rgb(5 5 5 / 6%)' };

const logout = () => useAuthStore.getState().logout();

export const MainLayout = () => {
  const login = useAuthStore((state) => state.user?.login);
  const isAdmin = useIsAdmin();
  const menuItems = useMemo(() => filterMenuItems(MENU_ITEMS, { isAdmin }), [isAdmin]);
  const hasMenu = menuItems.length > 0;

  const [isMenuOpen = false, setMenuOpen] = useLocalStorageState<boolean>(MENU_OPEN_STORAGE_KEY, {
    defaultValue: false,
  });
  const { loading, run } = useRequest(logout, { manual: true });

  return (
    <Root>
      {/* ход выгрузок на Яндекс Диск виден на любой странице */}
      <DiskUploadsTracker />
      <Header>
        <HeaderStart>
          {hasMenu ? (
            <Button
              type="text"
              icon={<MenuOutlined />}
              aria-label={isMenuOpen ? 'Скрыть меню' : 'Открыть меню'}
              aria-expanded={isMenuOpen}
              onClick={() => setMenuOpen(!isMenuOpen)}
            />
          ) : null}
          <LogoLink to="/">AI Photo Studio</LogoLink>
        </HeaderStart>
        <Space size="middle">
          <StorageMeter />
          <Typography.Text>
            <UserOutlined /> {login}
          </Typography.Text>
          <Button icon={<LogoutOutlined />} loading={loading} onClick={() => run()}>
            Выйти
          </Button>
        </Space>
      </Header>
      <Layout hasSider={hasMenu}>
        {hasMenu ? (
          <Layout.Sider
            theme="light"
            width={SIDER_WIDTH}
            collapsedWidth={0}
            collapsed={!isMenuOpen}
            trigger={null}
            style={SIDER_STYLE}
          >
            {isMenuOpen ? <SideMenu items={menuItems} /> : null}
          </Layout.Sider>
        ) : null}
        <Content>
          <Outlet />
        </Content>
      </Layout>
    </Root>
  );
};
