import CameraOutlined from '@ant-design/icons/es/icons/CameraOutlined';
import FileImageOutlined from '@ant-design/icons/es/icons/FileImageOutlined';
import HistoryOutlined from '@ant-design/icons/es/icons/HistoryOutlined';
import PictureOutlined from '@ant-design/icons/es/icons/PictureOutlined';
import SettingOutlined from '@ant-design/icons/es/icons/SettingOutlined';
import TeamOutlined from '@ant-design/icons/es/icons/TeamOutlined';
import { GENERATION_WORKFLOW_TITLES, GENERATION_WORKFLOWS } from 'constants/generations';
import type { ReactNode } from 'react';
import type { Path } from '~/router/router';

interface MenuItemBase {
  label: string;
  icon?: ReactNode;
  /** Пункт видит только администратор. Группа без видимых пунктов скрывается целиком. */
  adminOnly?: boolean;
}

export interface MenuLinkConfig extends MenuItemBase {
  path: Path;
}

export interface MenuGroupConfig extends MenuItemBase {
  key: string;
  children: MenuItemConfig[];
}

export type MenuItemConfig = MenuLinkConfig | MenuGroupConfig;

export const MENU_ITEMS: MenuItemConfig[] = [
  {
    // наборы фото с компьютера пользователя, общие для всех
    path: '/gallery',
    label: 'Галерея',
    icon: <CameraOutlined />,
  },
  {
    // у каждого сценария своя страница с его настройками
    key: 'generations',
    label: 'Генерация изображений',
    icon: <PictureOutlined />,
    children: GENERATION_WORKFLOWS.map((workflow): MenuLinkConfig => ({
      path: `/generations/${workflow}`,
      label: GENERATION_WORKFLOW_TITLES[workflow],
    })),
  },
  {
    // все генерации всех пользователей: что было на входе и что получилось
    path: '/generations/history',
    label: 'История генераций',
    icon: <HistoryOutlined />,
  },
  {
    key: 'logos',
    label: 'Оформление изображений',
    icon: <FileImageOutlined />,
    children: [
      { path: '/logo', label: 'Добавление логотипа' },
      { path: '/logo/svg', label: 'Добавление SVG' },
    ],
  },
  {
    path: '/users',
    label: 'Пользователи',
    icon: <TeamOutlined />,
    adminOnly: true,
  },
  {
    // ключ ComfyUI и токен Яндекс Диска: без них нет генерации и выгрузки
    path: '/settings',
    label: 'Настройки',
    icon: <SettingOutlined />,
    adminOnly: true,
  },
  // Журнал (/logs) в меню не показывается: администратор открывает его по прямой ссылке
];
