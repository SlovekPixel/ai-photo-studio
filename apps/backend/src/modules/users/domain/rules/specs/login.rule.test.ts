import { describe, expect, it } from 'vitest';
import { isReservedLogin, isSameLogin } from '~/modules/users/domain/rules/login.rule';

describe('login.rule', () => {
  it.each(['admin', 'Admin', 'ADMIN'])('Должен запрещать ник %s в любом регистре', (login) => {
    expect(isReservedLogin(login, 'admin')).toBe(true);
  });

  it('Должен запрещать ник администратора из env, даже если он не admin', () => {
    expect(isReservedLogin('Owner', 'owner')).toBe(true);
    // admin зарезервирован всегда, даже когда администратор переименован
    expect(isReservedLogin('admin', 'owner')).toBe(true);
  });

  it('Должен разрешать обычные ники, в том числе похожие на admin', () => {
    expect(isReservedLogin('maria', 'admin')).toBe(false);
    expect(isReservedLogin('admin2', 'admin')).toBe(false);
    expect(isReservedLogin('sysadmin', 'admin')).toBe(false);
  });

  it('Должен сравнивать ники без учёта регистра', () => {
    expect(isSameLogin('Maria', 'mARIA')).toBe(true);
    expect(isSameLogin('maria', 'mariya')).toBe(false);
  });
});
