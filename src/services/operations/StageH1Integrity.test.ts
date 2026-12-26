import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock('@/src/services/supabase/client', () => ({
  getSupabaseClient: () => ({
    from: mockFrom,
    rpc: mockRpc,
  }),
}));

import { createProductVariant, listProductVariants, listSales } from './salesService';
import { listWorkOrders } from './workOrdersService';
import { listFoodOrders } from './foodOrdersService';
import { createAppointment, listAppointments } from './appointmentsService';

const BIZ_A = '10000000-0000-0000-0000-0000000000a1';
const BIZ_B = '20000000-0000-0000-0000-0000000000b1';
const PROD_A = '30000000-0000-0000-0000-0000000000a1';
const CUST_A = '40000000-0000-0000-0000-0000000000a1';
const PROF_A = '50000000-0000-0000-0000-0000000000a1';
const VEH_A = '60000000-0000-0000-0000-0000000000a1';
const PET_A = '70000000-0000-0000-0000-0000000000a1';
const TABLE_A = '80000000-0000-0000-0000-0000000000a1';
const REC_A = '90000000-0000-0000-0000-0000000000a1';

function makeSelectQuery(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.in = () => Promise.resolve(result);
  chain.gte = () => chain;
  chain.lt = () => chain;
  chain.order = () => chain;
  chain.limit = () => Promise.resolve(result);
  chain.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return chain;
}

describe('Etapa H1 — Atomicidade de variações (H1.1) e erros em consultas auxiliares (H1.3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // --------------------------------------------------------------------------
  // H1.1 — createProductVariant via RPC atômica
  // --------------------------------------------------------------------------
  it('H1.1 cria variação sem estoque inicial usando RPC atômica única', async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          id: REC_A,
          business_id: BIZ_A,
          product_id: PROD_A,
          label: 'P · Branco',
          size: 'P',
          color: 'Branco',
          model: null,
          sku: 'CAM-P-BR',
          barcode: null,
          price_override_cents: null,
          stock_quantity: 0,
          min_stock_quantity: 2,
          is_active: true,
        },
      ],
      error: null,
    });

    const res = await createProductVariant({
      businessId: BIZ_A,
      productId: PROD_A,
      label: 'P · Branco',
      size: 'P',
      color: 'Branco',
      sku: 'CAM-P-BR',
      minStockQuantity: 2,
      initialStock: 0,
    });

    expect(res.ok).toBe(true);
    expect(res.data?.stockQuantity).toBe(0);
    expect(mockFrom).not.toHaveBeenCalled();
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith(
      'create_product_variant_with_initial_stock',
      expect.objectContaining({
        p_business_id: BIZ_A,
        p_product_id: PROD_A,
        p_initial_stock: 0,
      })
    );
  });

  it('H1.1 cria variação com estoque inicial e chave de idempotência preservada', async () => {
    mockRpc.mockResolvedValue({
      data: [
        {
          id: REC_A,
          business_id: BIZ_A,
          product_id: PROD_A,
          label: 'M · Preto',
          size: 'M',
          color: 'Preto',
          model: null,
          sku: 'CAM-M-PR',
          barcode: null,
          price_override_cents: 6500,
          stock_quantity: 15,
          min_stock_quantity: 3,
          is_active: true,
        },
      ],
      error: null,
    });

    const res = await createProductVariant({
      businessId: BIZ_A,
      productId: PROD_A,
      label: 'M · Preto',
      initialStock: 15,
      idempotencyKey: 'vinit-fixed-key-123',
    });

    expect(res.ok).toBe(true);
    expect(res.data?.stockQuantity).toBe(15);
    expect(mockRpc).toHaveBeenCalledWith(
      'create_product_variant_with_initial_stock',
      expect.objectContaining({
        p_business_id: BIZ_A,
        p_initial_stock: 15,
        p_idempotency_key: 'vinit-fixed-key-123',
      })
    );
  });

  it('H1.1 retorna erro quando a transação falha (simula rollback sem sucesso parcial)', async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: '23514', message: 'Falha ao registrar saldo inicial.' },
    });

    const res = await createProductVariant({
      businessId: BIZ_A,
      productId: PROD_A,
      label: 'G · Azul',
      initialStock: 10,
    });

    expect(res.ok).toBe(false);
    expect(res.data).toBeUndefined();
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('H1.1 retorna erro quando RPC devolve resposta vazia e rejeita negócio/estoque inválidos', async () => {
    const invalidBiz = await createProductVariant({
      businessId: 'invalido',
      productId: PROD_A,
      label: 'G · Azul',
      initialStock: 10,
    });
    expect(invalidBiz.ok).toBe(false);
    expect(mockRpc).not.toHaveBeenCalled();

    const negativeStock = await createProductVariant({
      businessId: BIZ_B,
      productId: PROD_A,
      label: 'G · Azul',
      initialStock: -3,
    });
    expect(negativeStock.ok).toBe(false);
    expect(mockRpc).not.toHaveBeenCalled();

    mockRpc.mockResolvedValue({ data: [], error: null });
    const empty = await createProductVariant({
      businessId: BIZ_A,
      productId: PROD_A,
      label: 'G · Azul',
      initialStock: 5,
    });
    expect(empty.ok).toBe(false);
    expect(empty.code).toBe('empty_response');
  });

  // --------------------------------------------------------------------------
  // H1.3 — Falhas silenciosas em consultas auxiliares
  // --------------------------------------------------------------------------
  it('H1.3 listProductVariants retorna erro se consulta auxiliar de products falhar', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'product_variants') {
        return makeSelectQuery({
          data: [
            {
              id: REC_A,
              business_id: BIZ_A,
              product_id: PROD_A,
              label: 'M · Preto',
              size: 'M',
              color: 'Preto',
              model: null,
              sku: null,
              barcode: null,
              price_override_cents: null,
              stock_quantity: 5,
              min_stock_quantity: 1,
              is_active: true,
            },
          ],
          error: null,
        });
      }
      if (table === 'products') {
        return makeSelectQuery({ data: null, error: { message: 'Failed to fetch' } });
      }
      return makeSelectQuery({ data: [], error: null });
    });

    const res = await listProductVariants(BIZ_A);
    expect(res.ok).toBe(false);
    expect(res.code).toBe('network_error');
  });

  it('H1.3 listSales falha quando sale_items ou customers falham, mas preserva lista vazia legítima', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'sales') return makeSelectQuery({ data: [], error: null });
      return makeSelectQuery({ data: [], error: null });
    });
    const emptySales = await listSales(BIZ_A);
    expect(emptySales.ok).toBe(true);
    expect(emptySales.data).toEqual([]);

    const saleRow = {
      id: REC_A,
      business_id: BIZ_A,
      sale_number: 1,
      customer_id: CUST_A,
      status: 'completed',
      subtotal_cents: 5000,
      discount_cents: 0,
      total_cents: 5000,
      payment_method: 'pix',
      notes: null,
      canceled_reason: null,
      canceled_at: null,
      created_at: '2026-12-25T10:00:00Z',
    };

    mockFrom.mockImplementation((table: string) => {
      if (table === 'sales') return makeSelectQuery({ data: [saleRow], error: null });
      if (table === 'sale_items') return makeSelectQuery({ data: null, error: { message: 'db boom' } });
      if (table === 'customers') return makeSelectQuery({ data: [{ id: CUST_A, full_name: 'Ana' }], error: null });
      return makeSelectQuery({ data: [], error: null });
    });
    expect((await listSales(BIZ_A)).ok).toBe(false);

    mockFrom.mockImplementation((table: string) => {
      if (table === 'sales') return makeSelectQuery({ data: [saleRow], error: null });
      if (table === 'sale_items') return makeSelectQuery({ data: [], error: null });
      if (table === 'customers') return makeSelectQuery({ data: null, error: { message: 'db boom' } });
      return makeSelectQuery({ data: [], error: null });
    });
    expect((await listSales(BIZ_A)).ok).toBe(false);
  });

  it('H1.3 listWorkOrders falha quando itens, clientes, veículos ou profissionais falham', async () => {
    const woRow = {
      id: REC_A,
      business_id: BIZ_A,
      order_number: 10,
      customer_id: CUST_A,
      vehicle_id: VEH_A,
      professional_id: PROF_A,
      status: 'open',
      reported_issue: 'Barulho no freio',
      diagnosis_notes: null,
      estimated_delivery_at: null,
      services_total_cents: 0,
      parts_total_cents: 0,
      discount_cents: 0,
      total_cents: 0,
      payment_method: null,
      canceled_reason: null,
      created_at: '2026-12-25T10:00:00Z',
    };

    for (const failingTable of ['work_order_items', 'customers', 'customer_vehicles', 'professionals']) {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'work_orders') return makeSelectQuery({ data: [woRow], error: null });
        if (table === failingTable) return makeSelectQuery({ data: null, error: { message: 'query failed' } });
        return makeSelectQuery({ data: [], error: null });
      });
      const res = await listWorkOrders(BIZ_A);
      expect(res.ok).toBe(false);
    }
  });

  it('H1.3 listFoodOrders falha quando itens, clientes ou mesas falham', async () => {
    const foRow = {
      id: REC_A,
      business_id: BIZ_A,
      order_number: 5,
      mode: 'dine_in',
      status: 'received',
      customer_id: CUST_A,
      table_id: TABLE_A,
      subtotal_cents: 4500,
      discount_cents: 0,
      total_cents: 4500,
      payment_method: null,
      notes: null,
      started_preparing_at: null,
      ready_at: null,
      completed_at: null,
      canceled_reason: null,
      created_at: '2026-12-25T10:00:00Z',
    };

    for (const failingTable of ['food_order_items', 'customers', 'dining_tables']) {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'food_orders') return makeSelectQuery({ data: [foRow], error: null });
        if (table === failingTable) return makeSelectQuery({ data: null, error: { message: 'query failed' } });
        return makeSelectQuery({ data: [], error: null });
      });
      const res = await listFoodOrders(BIZ_A);
      expect(res.ok).toBe(false);
    }
  });

  it('H1.3 listAppointments falha quando itens, clientes, profissionais, pets ou veículos falham', async () => {
    const apptRow = {
      id: REC_A,
      business_id: BIZ_A,
      customer_id: CUST_A,
      professional_id: PROF_A,
      pet_id: PET_A,
      vehicle_id: VEH_A,
      status: 'scheduled',
      starts_at: '2026-12-25T14:00:00Z',
      ends_at: '2026-12-25T14:30:00Z',
      duration_minutes: 30,
      total_cents: 4000,
      queue_number: null,
      notes: null,
      payment_method: null,
      canceled_reason: null,
      created_at: '2026-12-25T10:00:00Z',
    };

    for (const failingTable of [
      'appointment_items',
      'customers',
      'professionals',
      'customer_pets',
      'customer_vehicles',
    ]) {
      mockFrom.mockImplementation((table: string) => {
        if (table === 'appointments') return makeSelectQuery({ data: [apptRow], error: null });
        if (table === failingTable) return makeSelectQuery({ data: null, error: { message: 'query failed' } });
        return makeSelectQuery({ data: [], error: null });
      });
      const res = await listAppointments({ businessId: BIZ_A });
      expect(res.ok).toBe(false);
    }
  });

  // --------------------------------------------------------------------------
  // Retry único de idempotência em createAppointment (23505)
  // --------------------------------------------------------------------------
  it('createAppointment repete a chamada uma vez com a mesma p_idempotency_key ao receber 23505 de uq_appointments_business_idempotency', async () => {
    mockRpc
      .mockResolvedValueOnce({
        data: null,
        error: {
          code: '23505',
          message: 'duplicate key value violates unique constraint "uq_appointments_business_idempotency"',
        },
      })
      .mockResolvedValueOnce({
        data: REC_A,
        error: null,
      });

    const res = await createAppointment({
      businessId: BIZ_A,
      customerId: CUST_A,
      professionalId: PROF_A,
      serviceIds: [PROD_A],
      startsAtIso: '2026-12-27T14:00:00Z',
    });

    expect(res).toEqual({ ok: true, data: REC_A });
    expect(mockRpc).toHaveBeenCalledTimes(2);
    const firstArgs = mockRpc.mock.calls[0][1] as { p_idempotency_key: string };
    const secondArgs = mockRpc.mock.calls[1][1] as { p_idempotency_key: string };
    expect(mockRpc.mock.calls[0][0]).toBe('create_appointment_atomic');
    expect(mockRpc.mock.calls[1][0]).toBe('create_appointment_atomic');
    expect(firstArgs.p_idempotency_key).toBeTruthy();
    expect(secondArgs.p_idempotency_key).toBe(firstArgs.p_idempotency_key);
  });

  it('createAppointment faz no máximo um retry se o conflito 23505 de uq_appointments_business_idempotency persistir', async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: {
        code: '23505',
        details: 'Key (business_id, idempotency_key) violates uq_appointments_business_idempotency',
      },
    });

    const res = await createAppointment({
      businessId: BIZ_A,
      customerId: CUST_A,
      professionalId: PROF_A,
      serviceIds: [PROD_A],
      startsAtIso: '2026-12-27T14:00:00Z',
    });

    expect(res.ok).toBe(false);
    expect(res.code).toBe('conflict');
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  it('createAppointment não repete a chamada quando 23505 vem de outra constraint', async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: {
        code: '23505',
        constraint: 'uq_appointments_other_constraint',
        message: 'duplicate key value violates unique constraint "uq_appointments_other_constraint"',
      },
    });

    const res = await createAppointment({
      businessId: BIZ_A,
      customerId: CUST_A,
      professionalId: PROF_A,
      serviceIds: [PROD_A],
      startsAtIso: '2026-12-27T14:00:00Z',
    });

    expect(res.ok).toBe(false);
    expect(res.code).toBe('conflict');
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });
});
