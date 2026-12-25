import { describe, expect, it } from 'vitest';
import { sanitizeRedirectPath } from './navigation';
import { APP_ROUTES } from '@/src/types/routes';

describe('sanitizeRedirectPath', () => {
  it('permite rotas internas válidas preservando query strings', () => {
    expect(sanitizeRedirectPath('/painel')).toBe('/painel');
    expect(sanitizeRedirectPath('/configuracoes?aba=seguranca')).toBe(
      '/configuracoes?aba=seguranca'
    );
    expect(sanitizeRedirectPath('/configuracao/estabelecimento')).toBe(
      '/configuracao/estabelecimento'
    );
  });

  it('bloqueia open redirects externos, protocol-relative, barras invertidas e caracteres de controle', () => {
    expect(sanitizeRedirectPath('https://evil.com/painel')).toBe(APP_ROUTES.dashboard);
    expect(sanitizeRedirectPath('http://evil.com')).toBe(APP_ROUTES.dashboard);
    expect(sanitizeRedirectPath('//evil.com/painel')).toBe(APP_ROUTES.dashboard);
    expect(sanitizeRedirectPath('/\\evil.com')).toBe(APP_ROUTES.dashboard);
    expect(sanitizeRedirectPath('/painel\r\nLocation: https://evil.com')).toBe(
      APP_ROUTES.dashboard
    );
    expect(sanitizeRedirectPath(null)).toBe(APP_ROUTES.dashboard);
    expect(sanitizeRedirectPath('')).toBe(APP_ROUTES.dashboard);
  });

  it('evita loops de redirecionamento para rotas de autenticação e confirmação', () => {
    expect(sanitizeRedirectPath(APP_ROUTES.login)).toBe(APP_ROUTES.dashboard);
    expect(sanitizeRedirectPath(APP_ROUTES.register)).toBe(APP_ROUTES.dashboard);
    expect(sanitizeRedirectPath(APP_ROUTES.forgotPassword)).toBe(APP_ROUTES.dashboard);
    expect(sanitizeRedirectPath(APP_ROUTES.resetPassword)).toBe(APP_ROUTES.dashboard);
    expect(sanitizeRedirectPath(APP_ROUTES.confirmation)).toBe(APP_ROUTES.dashboard);
    expect(sanitizeRedirectPath('/entrar?next=/painel')).toBe(APP_ROUTES.dashboard);
  });
});
