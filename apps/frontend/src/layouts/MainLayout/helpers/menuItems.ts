import type { MenuProps } from 'antd';
import type { MenuGroupConfig, MenuItemConfig } from '~/pages/(root)/_constants/menuItems';

const isGroup = (item: MenuItemConfig): item is MenuGroupConfig => 'children' in item;

/** Оставляет пункты, доступные пользователю; пустые группы убирает. */
export const filterMenuItems = (
  items: MenuItemConfig[],
  { isAdmin }: { isAdmin: boolean },
): MenuItemConfig[] =>
  items.flatMap((item): MenuItemConfig[] => {
    if (item.adminOnly && !isAdmin) return [];
    if (!isGroup(item)) return [item];

    const children = filterMenuItems(item.children, { isAdmin });

    return children.length > 0 ? [{ ...item, children }] : [];
  });

/** Пункты для antd Menu: ключ ссылки — её путь, по нему и переходим. */
export const toAntdMenuItems = (items: MenuItemConfig[]): NonNullable<MenuProps['items']> =>
  items.map((item) =>
    isGroup(item)
      ? {
          key: item.key,
          label: item.label,
          icon: item.icon,
          children: toAntdMenuItems(item.children),
        }
      : { key: item.path, label: item.label, icon: item.icon },
  );

export const getGroupKeys = (items: MenuItemConfig[]): string[] =>
  items.flatMap((item) => (isGroup(item) ? [item.key, ...getGroupKeys(item.children)] : []));
