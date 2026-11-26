import { Menu } from 'antd';
import { useMemo } from 'react';
import { useLocation } from 'react-router';
import type { MenuItemConfig } from '~/pages/(root)/_constants/menuItems';
import { generationMenuPath } from '~/pages/(root)/generations/_navigation';
import { useNavigate, type Path } from '~/router/router';
import { getGroupKeys, toAntdMenuItems } from './helpers/menuItems';

interface SideMenuProps {
  items: MenuItemConfig[];
}

export const SideMenu = ({ items }: SideMenuProps) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const antdItems = useMemo(() => toAntdMenuItems(items), [items]);
  // групп немного — раскрываем все сразу, чтобы пункт был виден без лишнего клика
  const defaultOpenKeys = useMemo(() => getGroupKeys(items), [items]);

  return (
    <Menu
      mode="inline"
      items={antdItems}
      selectedKeys={[generationMenuPath(pathname)]}
      defaultOpenKeys={defaultOpenKeys}
      onClick={({ key }) => navigate(key as Path)}
    />
  );
};
