import { describe, expect, it } from 'vitest';
import type { MenuItemConfig } from '~/pages/(root)/_constants/menuItems';
import { filterMenuItems, getGroupKeys, toAntdMenuItems } from '../helpers/menuItems';

const items: MenuItemConfig[] = [
  { path: '/', label: 'Главная' },
  {
    key: 'admin',
    label: 'Администрирование',
    children: [{ path: '/logs', label: 'Журналирование', adminOnly: true }],
  },
];

describe('menuItems', () => {
  it('Должен показывать администратору все пункты', () => {
    expect(filterMenuItems(items, { isAdmin: true })).toEqual(items);
  });

  it('Должен прятать от обычного пользователя админские пункты и опустевшие группы', () => {
    expect(filterMenuItems(items, { isAdmin: false })).toEqual([{ path: '/', label: 'Главная' }]);
  });

  it('Должен строить пункты antd Menu с путём в качестве ключа', () => {
    expect(toAntdMenuItems(items)).toEqual([
      { key: '/', label: 'Главная', icon: undefined },
      {
        key: 'admin',
        label: 'Администрирование',
        icon: undefined,
        children: [{ key: '/logs', label: 'Журналирование', icon: undefined }],
      },
    ]);
  });

  it('Должен собирать ключи групп для раскрытия', () => {
    expect(getGroupKeys(items)).toEqual(['admin']);
  });
});
