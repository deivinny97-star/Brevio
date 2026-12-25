import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  captureAppError,
  registerErrorMonitorTransport,
  sanitizeErrorMessage,
} from './errorMonitor';

describe('errorMonitor', () => {
  afterEach(() => {
    registerErrorMonitorTransport(null);
    vi.restoreAllMocks();
  });

  it('remove e-mails, UUIDs, tokens Bearer/JWT e query strings das mensagens de erro', () => {
    const raw =
      'Falha em https://api.brevio.app/reset?token=abc para user@empresa.com id 550e8400-e29b-41d4-a716-446655440000 Bearer super-secret-token';
    const sanitized = sanitizeErrorMessage(new Error(raw));

    expect(sanitized).not.toContain('user@empresa.com');
    expect(sanitized).not.toContain('550e8400-e29b-41d4-a716-446655440000');
    expect(sanitized).not.toContain('super-secret-token');
    expect(sanitized).not.toContain('?token=abc');
    expect(sanitized).toContain('[REDACTED_EMAIL]');
    expect(sanitized).toContain('[REDACTED_ID]');
    expect(sanitized).toContain('[REDACTED_TOKEN]');
  });

  it('encaminha relatório sanitizado para transporte externo opcional sem quebrar a app se ele falhar', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const transport = vi.fn(() => {
      throw new Error('Transport offline');
    });
    registerErrorMonitorTransport(transport);

    const report = captureAppError(new Error('Erro para cliente@brevio.app'), {
      source: 'service',
    });

    expect(transport).toHaveBeenCalledTimes(1);
    expect(report.source).toBe('service');
    expect(report.message).not.toContain('cliente@brevio.app');
  });
});
