import { isValidUuid, validateRequiredText } from '@/src/lib/validation';
import type {
  CatalogCategoryFormInput,
  CatalogCategoryScope,
  ProductFormInput,
  RecordInventoryMovementInput,
  ServiceFormInput,
  StockMovementType,
} from '@/src/types/domain';

const VALID_SCOPES = new Set<CatalogCategoryScope>(['service', 'product', 'both']);
const VALID_MOVEMENT_TYPES = new Set<StockMovementType>(['in', 'out', 'adjustment']);
const MAX_MONEY_CENTS = 999_999_999; // R$ 9.999.999,99
const MAX_QUANTITY = 999_999_999.999;

export function generateIdempotencyKey(prefix = 'mov'): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  const rand = Math.random().toString(36).slice(2, 12);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Converte texto monetário em português/inglês ("45,90", "1.200,50", "45.90") para centavos inteiros.
 * Retorna null se vazio, ou NaN se inválido.
 */
export function parseCurrencyToCents(raw: string | null | undefined): number | null {
  const trimmed = (raw ?? '').trim().replace(/[R$\s]/gi, '');
  if (!trimmed) return null;

  let normalized = trimmed;
  if (trimmed.includes(',') && trimmed.includes('.')) {
    // Formato 1.234,56 -> remove pontos de milhar e troca vírgula por ponto
    normalized = trimmed.replace(/\./g, '').replace(',', '.');
  } else if (trimmed.includes(',')) {
    normalized = trimmed.replace(',', '.');
  }

  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) {
    return Number.NaN;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return Number.NaN;
  }

  return Math.round(parsed * 100);
}

export function formatCentsToBrl(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) {
    return '—';
  }
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(cents / 100);
}

export function formatCentsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) {
    return '';
  }
  return (cents / 100).toFixed(2).replace('.', ',');
}

/**
 * Converte quantidade decimal (até 3 casas) aceitando vírgula ou ponto.
 * Retorna null se vazio, ou NaN se inválido.
 */
export function parseDecimalQuantity(raw: string | null | undefined): number | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;

  let normalized = trimmed;
  if (trimmed.includes(',') && trimmed.includes('.')) {
    normalized = trimmed.replace(/\./g, '').replace(',', '.');
  } else if (trimmed.includes(',')) {
    normalized = trimmed.replace(',', '.');
  }

  if (!/^-?\d+(\.\d{1,3})?$/.test(normalized)) {
    return Number.NaN;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return Number.NaN;
  }
  return Math.round(parsed * 1000) / 1000;
}

export function formatQuantityBr(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  return new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 3,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 1,
  }).format(value);
}

export function validateCategoryForm(input: CatalogCategoryFormInput): {
  valid: boolean;
  error?: string;
  fieldErrors: Partial<Record<'name' | 'description' | 'scope', string>>;
  normalized: {
    name: string;
    description: string | null;
    scope: CatalogCategoryScope;
  };
} {
  const fieldErrors: Partial<Record<'name' | 'description' | 'scope', string>> = {};
  const name = input.name.trim();
  const description = input.description?.trim() ?? '';
  const scope = input.scope;

  const nameError = validateRequiredText(name, 'o nome da categoria', 2);
  if (nameError) {
    fieldErrors.name = nameError;
  } else if (name.length > 80) {
    fieldErrors.name = 'O nome da categoria deve ter no máximo 80 caracteres.';
  }

  if (description.length > 400) {
    fieldErrors.description = 'A descrição deve ter no máximo 400 caracteres.';
  }

  if (!VALID_SCOPES.has(scope)) {
    fieldErrors.scope = 'Selecione um escopo válido para a categoria.';
  }

  const firstError = Object.values(fieldErrors)[0];
  return {
    valid: !firstError,
    error: firstError,
    fieldErrors,
    normalized: {
      name,
      description: description || null,
      scope,
    },
  };
}

export function validateServiceForm(input: ServiceFormInput): {
  valid: boolean;
  error?: string;
  fieldErrors: Partial<Record<'name' | 'description' | 'categoryId' | 'price' | 'durationMinutes', string>>;
  normalized: {
    name: string;
    description: string | null;
    categoryId: string | null;
    priceCents: number;
    durationMinutes: number | null;
  };
} {
  const fieldErrors: Partial<Record<'name' | 'description' | 'categoryId' | 'price' | 'durationMinutes', string>> = {};
  const name = input.name.trim();
  const description = input.description?.trim() ?? '';
  const rawCategoryId = input.categoryId?.trim() ?? '';
  const rawDuration = input.durationMinutes?.trim() ?? '';

  const nameError = validateRequiredText(name, 'o nome do serviço', 2);
  if (nameError) {
    fieldErrors.name = nameError;
  } else if (name.length > 120) {
    fieldErrors.name = 'O nome do serviço deve ter no máximo 120 caracteres.';
  }

  if (description.length > 1000) {
    fieldErrors.description = 'A descrição deve ter no máximo 1000 caracteres.';
  }

  if (rawCategoryId && !isValidUuid(rawCategoryId)) {
    fieldErrors.categoryId = 'Selecione uma categoria válida.';
  }

  const parsedPrice = parseCurrencyToCents(input.price);
  let priceCents = 0;
  if (parsedPrice === null) {
    fieldErrors.price = 'Informe o preço do serviço (use 0,00 se gratuito).';
  } else if (Number.isNaN(parsedPrice) || parsedPrice < 0 || parsedPrice > MAX_MONEY_CENTS) {
    fieldErrors.price = 'Informe um preço válido maior ou igual a zero.';
  } else {
    priceCents = parsedPrice;
  }

  let durationMinutes: number | null = null;
  if (rawDuration) {
    if (!/^\d+$/.test(rawDuration)) {
      fieldErrors.durationMinutes = 'A duração deve ser um número inteiro de minutos.';
    } else {
      const minutes = Number(rawDuration);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 10080) {
        fieldErrors.durationMinutes = 'Informe uma duração entre 1 e 10080 minutos.';
      } else {
        durationMinutes = minutes;
      }
    }
  }

  const firstError = Object.values(fieldErrors)[0];
  return {
    valid: !firstError,
    error: firstError,
    fieldErrors,
    normalized: {
      name,
      description: description || null,
      categoryId: rawCategoryId || null,
      priceCents,
      durationMinutes,
    },
  };
}

export function validateProductForm(
  input: ProductFormInput,
  options: { mode: 'create' | 'edit' }
): {
  valid: boolean;
  error?: string;
  fieldErrors: Partial<
    Record<
      'name' | 'description' | 'categoryId' | 'sku' | 'barcode' | 'price' | 'cost' | 'minStockQuantity' | 'initialStock',
      string
    >
  >;
  normalized: {
    name: string;
    description: string | null;
    categoryId: string | null;
    sku: string | null;
    barcode: string | null;
    priceCents: number;
    costCents: number | null;
    trackInventory: boolean;
    minStockQuantity: number;
    initialStock: number;
  };
} {
  const fieldErrors: Partial<
    Record<
      'name' | 'description' | 'categoryId' | 'sku' | 'barcode' | 'price' | 'cost' | 'minStockQuantity' | 'initialStock',
      string
    >
  > = {};

  const name = input.name.trim();
  const description = input.description?.trim() ?? '';
  const rawCategoryId = input.categoryId?.trim() ?? '';
  const sku = input.sku?.trim() ?? '';
  const barcode = input.barcode?.trim() ?? '';

  const nameError = validateRequiredText(name, 'o nome do produto', 2);
  if (nameError) {
    fieldErrors.name = nameError;
  } else if (name.length > 120) {
    fieldErrors.name = 'O nome do produto deve ter no máximo 120 caracteres.';
  }

  if (description.length > 1000) {
    fieldErrors.description = 'A descrição deve ter no máximo 1000 caracteres.';
  }

  if (rawCategoryId && !isValidUuid(rawCategoryId)) {
    fieldErrors.categoryId = 'Selecione uma categoria válida.';
  }

  if (sku.length > 64) {
    fieldErrors.sku = 'O SKU deve ter no máximo 64 caracteres.';
  }

  if (barcode.length > 64) {
    fieldErrors.barcode = 'O código de barras deve ter no máximo 64 caracteres.';
  }

  const parsedPrice = parseCurrencyToCents(input.price);
  let priceCents = 0;
  if (parsedPrice === null) {
    fieldErrors.price = 'Informe o preço de venda do produto.';
  } else if (Number.isNaN(parsedPrice) || parsedPrice < 0 || parsedPrice > MAX_MONEY_CENTS) {
    fieldErrors.price = 'Informe um preço de venda válido maior ou igual a zero.';
  } else {
    priceCents = parsedPrice;
  }

  let costCents: number | null = null;
  const parsedCost = parseCurrencyToCents(input.cost);
  if (parsedCost !== null) {
    if (Number.isNaN(parsedCost) || parsedCost < 0 || parsedCost > MAX_MONEY_CENTS) {
      fieldErrors.cost = 'Informe um custo válido maior ou igual a zero.';
    } else {
      costCents = parsedCost;
    }
  }

  let minStockQuantity = 0;
  if (input.trackInventory) {
    const parsedMin = parseDecimalQuantity(input.minStockQuantity);
    if (parsedMin !== null) {
      if (Number.isNaN(parsedMin) || parsedMin < 0 || parsedMin > MAX_QUANTITY) {
        fieldErrors.minStockQuantity = 'Informe um estoque mínimo válido (>= 0).';
      } else {
        minStockQuantity = parsedMin;
      }
    }
  }

  let initialStock = 0;
  if (options.mode === 'create' && input.trackInventory) {
    const parsedInitial = parseDecimalQuantity(input.initialStock);
    if (parsedInitial !== null) {
      if (Number.isNaN(parsedInitial) || parsedInitial < 0 || parsedInitial > MAX_QUANTITY) {
        fieldErrors.initialStock = 'Informe um saldo inicial válido (>= 0).';
      } else {
        initialStock = parsedInitial;
      }
    }
  }

  const firstError = Object.values(fieldErrors)[0];
  return {
    valid: !firstError,
    error: firstError,
    fieldErrors,
    normalized: {
      name,
      description: description || null,
      categoryId: rawCategoryId || null,
      sku: sku || null,
      barcode: barcode || null,
      priceCents,
      costCents,
      trackInventory: Boolean(input.trackInventory),
      minStockQuantity,
      initialStock,
    },
  };
}

export function validateInventoryMovementForm(input: RecordInventoryMovementInput): {
  valid: boolean;
  error?: string;
  fieldErrors: Partial<Record<'productId' | 'movementType' | 'quantity' | 'reason', string>>;
  normalized: {
    productId: string;
    movementType: StockMovementType;
    quantity: number;
    reason: string;
    idempotencyKey: string;
  };
} {
  const fieldErrors: Partial<Record<'productId' | 'movementType' | 'quantity' | 'reason', string>> = {};
  const reason = input.reason.trim();
  const idempotencyKey = input.idempotencyKey.trim();

  if (!isValidUuid(input.productId)) {
    fieldErrors.productId = 'Selecione um produto válido.';
  }

  if (!VALID_MOVEMENT_TYPES.has(input.movementType)) {
    fieldErrors.movementType = 'Selecione um tipo de movimentação válido.';
  }

  const parsedQty = parseDecimalQuantity(input.quantity);
  let quantity = 0;
  if (parsedQty === null || Number.isNaN(parsedQty) || parsedQty > MAX_QUANTITY) {
    fieldErrors.quantity = 'Informe uma quantidade válida (até 3 casas decimais).';
  } else if (input.movementType === 'adjustment' && parsedQty < 0) {
    fieldErrors.quantity = 'O saldo contado no ajuste não pode ser negativo.';
  } else if ((input.movementType === 'in' || input.movementType === 'out') && parsedQty <= 0) {
    fieldErrors.quantity = 'A quantidade deve ser maior que zero.';
  } else {
    quantity = parsedQty;
  }

  if (reason.length < 3) {
    fieldErrors.reason = 'Descreva o motivo com pelo menos 3 caracteres.';
  } else if (reason.length > 300) {
    fieldErrors.reason = 'O motivo deve ter no máximo 300 caracteres.';
  }

  const firstError = Object.values(fieldErrors)[0];
  return {
    valid: !firstError,
    error: firstError,
    fieldErrors,
    normalized: {
      productId: input.productId,
      movementType: input.movementType,
      quantity,
      reason,
      idempotencyKey: idempotencyKey || generateIdempotencyKey('mov'),
    },
  };
}
