import { MAX_ACTIVE_INVITES, MAX_USERS } from 'constants/users';

export interface OccupiedSlotsType {
  /** Учётные записи в БД. */
  accounts: number;
  /** Действующие ссылки: каждая — будущий пользователь, место за ней уже закреплено. */
  invites: number;
}

/** Администратор тоже занимает место, хотя живёт в env, а не в БД. */
export const countOccupiedSlots = ({ accounts, invites }: OccupiedSlotsType): number =>
  1 + accounts + invites;

/** Можно ли занять ещё одно место, не превысив MAX_USERS. */
export const hasFreeUserSlot = (occupied: OccupiedSlotsType): boolean =>
  countOccupiedSlots(occupied) < MAX_USERS;

/** Можно ли выдать ещё одну ссылку: одновременно их не больше MAX_ACTIVE_INVITES (защита от спама). */
export const hasFreeInviteSlot = (activeInvites: number): boolean =>
  activeInvites < MAX_ACTIVE_INVITES;
