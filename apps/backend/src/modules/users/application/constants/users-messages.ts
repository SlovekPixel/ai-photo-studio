import { MAX_USERS } from 'constants/users';

export const USERS_MESSAGES = {
  userNotFound: 'Пользователь не найден',
  adminDescription: 'Администратор',
  loginReserved: 'Этот ник зарезервирован',
  loginTaken: 'Пользователь с таким ником уже есть',
  inviteExists: 'На этот ник уже есть действующая ссылка',
  inviteNotFound: 'Ссылка недействительна или устарела',
  activeInviteNotFound: 'Действующей ссылки на этот ник нет',
  usersLimitReached: `Достигнут лимит: ${MAX_USERS} пользователей, включая администратора`,
  usersLimitDetails: 'Удалите пользователя или отзовите неиспользованную ссылку',
  activeInviteExists: 'Уже есть действующая ссылка-приглашение',
  activeInviteDetails:
    'Новую можно создать, когда текущую используют, она истечёт или вы её отзовёте',
} as const;
