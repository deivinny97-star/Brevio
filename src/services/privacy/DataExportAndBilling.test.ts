import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetSupabaseClient = vi.fn();

vi.mock('@/src/services/supabase/client', () => ({
  getSupabaseClient: () => mockGetSupabaseClient(),
}));

import { buildPersonalDataExport } from '@/src/services/privacy/dataExportService';
import { mapMercadoPagoStatusToSubscription } from '@/src/services/billing/mercadoPagoContracts';

describe('buildPersonalDataExport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('falha com mensagem clara quando Supabase não está configurado', async () => {
    mockGetSupabaseClient.mockReturnValue(null);

    const res = await buildPersonalDataExport({ id: 'user-1', email: 'titular@brevio.app' });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Supabase');
  });

  it('exporta apenas perfil e vínculos autorizados sem vazar tokens ou campos extras', async () => {
    const profileQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          full_name: 'Ana Silva',
          phone: '11999990000',
          created_at: '2026-01-01T10:00:00Z',
          updated_at: '2026-01-02T10:00:00Z',
        },
        error: null,
      }),
    };

    const membersQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [
          {
            business_id: 'biz-1',
            role: 'owner',
            is_active: true,
            created_at: '2026-01-01T11:00:00Z',
          },
        ],
        error: null,
      }),
    };

    const businessesQuery = {
      select: vi.fn().mockReturnThis(),
      in: vi.fn().mockResolvedValue({
        data: [{ id: 'biz-1', name: 'Studio Centro' }],
        error: null,
      }),
    };

    mockGetSupabaseClient.mockReturnValue({
      from: (table: string) => {
        if (table === 'profiles') return profileQuery;
        if (table === 'business_members') return membersQuery;
        if (table === 'businesses') return businessesQuery;
        throw new Error(`Tabela inesperada: ${table}`);
      },
    });

    const res = await buildPersonalDataExport({ id: 'user-1', email: 'ana@exemplo.com' });
    expect(res.ok).toBe(true);
    expect(res.data?.schemaVersion).toBe('1.0');
    expect(res.data?.account.userId).toBe('user-1');
    expect(res.data?.account.email).toBe('ana@exemplo.com');
    expect(res.data?.account.profile?.fullName).toBe('Ana Silva');
    expect(res.data?.memberships).toEqual([
      {
        businessId: 'biz-1',
        businessName: 'Studio Centro',
        role: 'owner',
        isActive: true,
        createdAt: '2026-01-01T11:00:00Z',
      },
    ]);
    expect(membersQuery.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(businessesQuery.in).toHaveBeenCalledWith('id', ['biz-1']);
  });

  it('propaga erro explícito quando consulta de estabelecimentos falha', async () => {
    mockGetSupabaseClient.mockReturnValue({
      from: (table: string) => {
        if (table === 'profiles') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          };
        }
        if (table === 'business_members') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockResolvedValue({
              data: [
                {
                  business_id: 'biz-1',
                  role: 'staff',
                  is_active: true,
                  created_at: '2026-01-01T11:00:00Z',
                },
              ],
              error: null,
            }),
          };
        }
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockResolvedValue({
            data: null,
            error: { message: 'permission denied' },
          }),
        };
      },
    });

    const res = await buildPersonalDataExport({ id: 'user-1', email: 'staff@exemplo.com' });
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
  });
});

describe('mapMercadoPagoStatusToSubscription', () => {
  it('mapeia status válidos e opera em fail-closed para valores desconhecidos', () => {
    expect(mapMercadoPagoStatusToSubscription('authorized')).toBe('active');
    expect(mapMercadoPagoStatusToSubscription('APPROVED')).toBe('active');
    expect(mapMercadoPagoStatusToSubscription('pending')).toBe('past_due');
    expect(mapMercadoPagoStatusToSubscription('paused')).toBe('paused');
    expect(mapMercadoPagoStatusToSubscription('cancelled')).toBe('canceled');
    expect(mapMercadoPagoStatusToSubscription('canceled')).toBe('canceled');
    expect(mapMercadoPagoStatusToSubscription('rejected')).toBe('canceled');
    expect(mapMercadoPagoStatusToSubscription('refunded')).toBe('canceled');
    expect(mapMercadoPagoStatusToSubscription('charged_back')).toBe('canceled');
    // Fail-closed: nunca ativa assinatura em status inesperado
    expect(mapMercadoPagoStatusToSubscription('unknown_status')).toBe('paused');
    expect(mapMercadoPagoStatusToSubscription('')).toBe('paused');
    expect(mapMercadoPagoStatusToSubscription(null)).toBe('paused');
    expect(mapMercadoPagoStatusToSubscription(undefined)).toBe('paused');
  });
});
