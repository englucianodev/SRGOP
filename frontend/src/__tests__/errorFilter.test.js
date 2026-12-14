import { describe, expect, it } from 'vitest';
import { isStaleSessionError } from '../services/errorFilter';

describe('isStaleSessionError', () => {
  it('ignora 401 de requisição da sessão antiga depois de sair', () => {
    expect(isStaleSessionError({ status: 401, url: '/auth/activity' }, true)).toBe(true);
  });

  it('mostra a recusa do login mesmo depois de sair na mesma aba', () => {
    expect(isStaleSessionError({ status: 401, url: '/auth/login' }, true)).toBe(false);
  });

  it('mostra a recusa do cadastro mesmo depois de sair na mesma aba', () => {
    expect(isStaleSessionError({ status: 401, url: '/auth/register' }, true)).toBe(false);
  });

  it('não ignora 401 enquanto a sessão está ativa', () => {
    expect(isStaleSessionError({ status: 401, url: '/auth/activity' }, false)).toBe(false);
  });

  it('não ignora outros códigos depois de sair', () => {
    expect(isStaleSessionError({ status: 423, url: '/auth/login' }, true)).toBe(false);
    expect(isStaleSessionError({ status: 500, url: '/occurrences' }, true)).toBe(false);
  });

  it('aceita URL absoluta ou com parâmetros', () => {
    expect(isStaleSessionError({ status: 401, url: 'http://x/api/auth/login?a=1' }, true)).toBe(false);
    expect(isStaleSessionError({ status: 401 }, true)).toBe(true);
  });
});
