import { MAX_USERS } from 'constants/users';
import { describe, expect, it } from 'vitest';
import {
  countOccupiedSlots,
  hasFreeInviteSlot,
  hasFreeUserSlot,
} from '~/modules/users/domain/rules/users-limit.rule';

describe('users-limit.rule', () => {
  it('Должен считать администратора, учётные записи и действующие ссылки', () => {
    expect(countOccupiedSlots({ accounts: 0, invites: 0 })).toBe(1);
    expect(countOccupiedSlots({ accounts: 3, invites: 2 })).toBe(6);
  });

  it(`Должен пускать ровно до ${MAX_USERS} пользователей вместе с администратором`, () => {
    expect(MAX_USERS).toBe(10);
    expect(hasFreeUserSlot({ accounts: 7, invites: 1 })).toBe(true);
    expect(hasFreeUserSlot({ accounts: 8, invites: 1 })).toBe(false);
    expect(hasFreeUserSlot({ accounts: 9, invites: 0 })).toBe(false);
  });

  it('Должен разрешать только одну действующую ссылку одновременно', () => {
    expect(hasFreeInviteSlot(0)).toBe(true);
    expect(hasFreeInviteSlot(1)).toBe(false);
  });
});
