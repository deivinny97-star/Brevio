import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, Eye, Plus, RefreshCw, ShoppingCart, Trash2, XCircle } from 'lucide-react';
import { AppShell } from '@/src/components/layout/AppShell';
import { PageMeta } from '@/src/components/seo/PageMeta';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  SegmentedTabs,
  Select,
  Spinner,
  type TabItem,
} from '@/src/components/ui';
import { FloatingError } from '@/src/components/ui/FloatingError';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import {
  formatCentsToBrl,
  formatQuantityBr,
  generateIdempotencyKey,
  parseCurrencyToCents,
  parseDecimalQuantity,
} from '@/src/lib/catalogValidation';
import { formatDateTimeBr } from '@/src/lib/operationsValidation';
import { listBusinessCustomers } from '@/src/services/customers/customersService';
import { listBusinessProducts } from '@/src/services/catalog/productsService';
import {
  cancelSale,
  createProductVariant,
  createSale,
  listProductVariants,
  listSales,
  recordVariantStockMovement,
} from '@/src/services/operations/salesService';
import {
  PAYMENT_METHOD_LABELS,
  SALE_STATUS_LABELS,
  STOCK_MOVEMENT_TYPE_LABELS,
  type CustomerRecord,
  type PaymentMethod,
  type ProductRecord,
  type ProductVariantRecord,
  type SaleRecord,
  type StockMovementType,
} from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';

type Tab = 'new' | 'history' | 'variants';

interface CartLine {
  key: string;
  productId: string;
  variantId: string | null;
  productName: string;
  variantLabel: string | null;
  unitPriceCents: number;
  quantity: number;
}

const PAYMENT_OPTIONS = (Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((key) => ({
  value: key,
  label: PAYMENT_METHOD_LABELS[key],
}));

const MOVEMENT_OPTIONS = (Object.keys(STOCK_MOVEMENT_TYPE_LABELS) as StockMovementType[]).map(
  (key) => ({
    value: key,
    label: STOCK_MOVEMENT_TYPE_LABELS[key],
  })
);

function SalesWorkspace({
  businessId,
  segmentSlug,
  timezone,
}: {
  businessId: string;
  segmentSlug: string;
  timezone: string;
}) {
  const { permissions } = useActiveBusiness();
  const isClothing = segmentSlug === 'clothing-store';
  const isShoe = segmentSlug === 'shoe-store';
  const isRetailWithVariants = isClothing || isShoe;
  const isMiniMarket = segmentSlug === 'mini-market';
  const cancelFormId = useId();
  const variantFormId = useId();
  const moveFormId = useId();

  const tabs: TabItem<Tab>[] = [
    { value: 'new', label: 'Nova venda' },
    { value: 'history', label: 'Histórico' },
    { value: 'variants', label: isRetailWithVariants ? 'Grade e variações' : 'Variações' },
  ];

  const [tab, setTab] = useState<Tab>('new');
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [variants, setVariants] = useState<ProductVariantRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Busca rápida / PDV
  const [productSearch, setProductSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [discountInput, setDiscountInput] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [submittingSale, setSubmittingSale] = useState(false);

  // Modal de detalhes e cancelamento
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);
  const [cancelTarget, setCancelTarget] = useState<SaleRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelingSale, setCancelingSale] = useState(false);

  // Modal de nova variação
  const [variantModalOpen, setVariantModalOpen] = useState(false);
  const [varProductId, setVarProductId] = useState('');
  const [varLabel, setVarLabel] = useState('');
  const [varSize, setVarSize] = useState('');
  const [varColor, setVarColor] = useState('');
  const [varModel, setVarModel] = useState('');
  const [varSku, setVarSku] = useState('');
  const [varBarcode, setVarBarcode] = useState('');
  const [varPriceOverride, setVarPriceOverride] = useState('');
  const [varMinStock, setVarMinStock] = useState('0');
  const [varInitialStock, setVarInitialStock] = useState('0');
  const [savingVariant, setSavingVariant] = useState(false);
  const variantIdempotencyKeyRef = useRef<string | null>(null);

  // Modal de movimentação de estoque da variação
  const [movTarget, setMovTarget] = useState<ProductVariantRecord | null>(null);
  const [movType, setMovType] = useState<StockMovementType>('in');
  const [movQty, setMovQty] = useState('1');
  const [movReason, setMovReason] = useState('');
  const [savingMov, setSavingMov] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [prodRes, varRes, custRes, salesRes] = await Promise.all([
      listBusinessProducts({ businessId, status: 'active', page: 1, pageSize: 50 }),
      listProductVariants(businessId),
      listBusinessCustomers({ businessId, status: 'active', page: 1, pageSize: 50 }),
      listSales(businessId),
    ]);

    const firstError =
      (!prodRes.ok && prodRes.error) ||
      (!varRes.ok && varRes.error) ||
      (!custRes.ok && custRes.error) ||
      (!salesRes.ok && salesRes.error) ||
      null;

    if (firstError) {
      setError(firstError);
    }

    if (prodRes.ok && prodRes.data) setProducts(prodRes.data.items);
    if (varRes.ok && varRes.data) setVariants(varRes.data);
    if (custRes.ok && custRes.data) setCustomers(custRes.data.items);
    if (salesRes.ok && salesRes.data) setSales(salesRes.data);
    setLoading(false);
  }, [businessId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  const variantsByProduct = useMemo(() => {
    const map = new Map<string, ProductVariantRecord[]>();
    for (const v of variants) {
      const list = map.get(v.productId) ?? [];
      list.push(v);
      map.set(v.productId, list);
    }
    return map;
  }, [variants]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => {
      const pMatch =
        p.name.toLowerCase().includes(q) ||
        (p.sku ?? '').toLowerCase().includes(q) ||
        (p.barcode ?? '').toLowerCase().includes(q);
      if (pMatch) return true;
      const vars = variantsByProduct.get(p.id) ?? [];
      return vars.some(
        (v) =>
          v.label.toLowerCase().includes(q) ||
          (v.sku ?? '').toLowerCase().includes(q) ||
          (v.barcode ?? '').toLowerCase().includes(q) ||
          (v.size ?? '').toLowerCase().includes(q) ||
          (v.color ?? '').toLowerCase().includes(q)
      );
    });
  }, [products, productSearch, variantsByProduct]);

  const addToCart = (product: ProductRecord, variant: ProductVariantRecord | null) => {
    const key = variant ? `${product.id}:${variant.id}` : product.id;
    const unitPriceCents = variant?.priceOverrideCents ?? product.priceCents;
    setCart((prev) => {
      const existing = prev.find((line) => line.key === key);
      if (existing) {
        return prev.map((line) =>
          line.key === key ? { ...line, quantity: Number((line.quantity + 1).toFixed(3)) } : line
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          variantId: variant?.id ?? null,
          productName: product.name,
          variantLabel: variant?.label ?? null,
          unitPriceCents,
          quantity: 1,
        },
      ];
    });
    setFeedback(null);
  };

  const updateCartQuantity = (key: string, rawValue: string) => {
    const parsed = parseDecimalQuantity(rawValue);
    if (parsed === null || Number.isNaN(parsed) || parsed <= 0) return;
    setCart((prev) => prev.map((line) => (line.key === key ? { ...line, quantity: parsed } : line)));
  };

  const removeFromCart = (key: string) => {
    setCart((prev) => prev.filter((line) => line.key !== key));
  };

  const subtotalCents = useMemo(
    () => cart.reduce((acc, line) => acc + Math.round(line.unitPriceCents * line.quantity), 0),
    [cart]
  );

  const parsedDiscountCents = useMemo(() => {
    if (!permissions.canApplyDiscounts || !discountInput.trim()) return 0;
    const parsed = parseCurrencyToCents(discountInput);
    if (parsed === null || Number.isNaN(parsed) || parsed < 0) return -1;
    return parsed;
  }, [discountInput, permissions.canApplyDiscounts]);

  const estimatedTotalCents =
    parsedDiscountCents >= 0 ? Math.max(0, subtotalCents - parsedDiscountCents) : subtotalCents;

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (cart.length === 0) {
      setError('Adicione pelo menos um produto à venda antes de finalizar.');
      return;
    }

    if (parsedDiscountCents < 0) {
      setError('Informe um valor de desconto válido (ex.: 10,00).');
      return;
    }

    if (parsedDiscountCents > subtotalCents) {
      setError('O desconto não pode ultrapassar o subtotal da venda.');
      return;
    }

    setSubmittingSale(true);
    const res = await createSale({
      businessId,
      customerId: selectedCustomerId || null,
      paymentMethod,
      discountCents: permissions.canApplyDiscounts ? parsedDiscountCents : 0,
      notes: saleNotes,
      items: cart.map((line) => ({
        productId: line.productId,
        variantId: line.variantId,
        quantity: line.quantity,
      })),
      idempotencyKey: generateIdempotencyKey('sale'),
    });
    setSubmittingSale(false);

    if (!res.ok) {
      setError(res.error ?? 'Não foi possível finalizar a venda.');
      return;
    }

    setCart([]);
    setSelectedCustomerId('');
    setDiscountInput('');
    setSaleNotes('');
    setProductSearch('');
    setFeedback('Venda registrada com sucesso. Valores finais e estoque foram atualizados.');
    await loadAll();
  };

  const handleCancelSale = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setError(null);
    setCancelingSale(true);
    const res = await cancelSale({
      businessId,
      saleId: cancelTarget.id,
      reason: cancelReason,
    });
    setCancelingSale(false);

    if (!res.ok) {
      setError(res.error ?? 'Não foi possível cancelar a venda.');
      return;
    }

    setCancelTarget(null);
    setCancelReason('');
    setFeedback('Venda cancelada e estoque estornado com sucesso.');
    await loadAll();
  };

  const handleCreateVariant = async (e: FormEvent) => {
    e.preventDefault();
    if (savingVariant) return;
    setError(null);
    setFeedback(null);

    let priceOverrideCents: number | null = null;
    if (varPriceOverride.trim()) {
      const parsed = parseCurrencyToCents(varPriceOverride);
      if (parsed === null || Number.isNaN(parsed) || parsed < 0) {
        setError('Informe um preço específico válido ou deixe em branco para usar o preço do produto.');
        return;
      }
      priceOverrideCents = parsed;
    }

    const minStock = parseDecimalQuantity(varMinStock) ?? 0;
    const initialStock = parseDecimalQuantity(varInitialStock) ?? 0;
    if (Number.isNaN(minStock) || minStock < 0 || Number.isNaN(initialStock) || initialStock < 0) {
      setError('Informe quantidades de estoque válidas (maiores ou iguais a zero).');
      return;
    }

    const autoLabel =
      varLabel.trim() ||
      [varSize.trim(), varColor.trim(), varModel.trim()].filter(Boolean).join(' · ');

    if (!variantIdempotencyKeyRef.current) {
      variantIdempotencyKeyRef.current = generateIdempotencyKey('vinit');
    }

    setSavingVariant(true);
    const res = await createProductVariant({
      businessId,
      productId: varProductId,
      label: autoLabel,
      size: varSize,
      color: varColor,
      model: varModel,
      sku: varSku,
      barcode: varBarcode,
      priceOverrideCents,
      minStockQuantity: minStock,
      initialStock,
      idempotencyKey: variantIdempotencyKeyRef.current,
    });
    setSavingVariant(false);

    if (!res.ok) {
      setError(res.error ?? 'Não foi possível cadastrar a variação.');
      return;
    }

    variantIdempotencyKeyRef.current = null;
    setVariantModalOpen(false);
    setVarProductId('');
    setVarLabel('');
    setVarSize('');
    setVarColor('');
    setVarModel('');
    setVarSku('');
    setVarBarcode('');
    setVarPriceOverride('');
    setVarMinStock('0');
    setVarInitialStock('0');
    setFeedback('Variação cadastrada com sucesso.');
    await loadAll();
  };

  const handleMoveVariantStock = async (e: FormEvent) => {
    e.preventDefault();
    if (!movTarget) return;
    setError(null);
    const parsedQty = parseDecimalQuantity(movQty);
    if (parsedQty === null || Number.isNaN(parsedQty)) {
      setError('Informe uma quantidade válida.');
      return;
    }
    if ((movType === 'in' || movType === 'out') && parsedQty <= 0) {
      setError('A quantidade deve ser maior que zero.');
      return;
    }
    if (movType === 'adjustment' && parsedQty < 0) {
      setError('O saldo ajustado não pode ser negativo.');
      return;
    }
    if (movReason.trim().length < 3) {
      setError('Informe o motivo da movimentação (mínimo 3 caracteres).');
      return;
    }

    setSavingMov(true);
    const res = await recordVariantStockMovement({
      businessId,
      variantId: movTarget.id,
      movementType: movType,
      quantity: parsedQty,
      reason: movReason,
    });
    setSavingMov(false);

    if (!res.ok) {
      setError(res.error ?? 'Não foi possível movimentar o estoque da variação.');
      return;
    }

    setMovTarget(null);
    setMovQty('1');
    setMovReason('');
    setFeedback('Estoque da variação atualizado com sucesso.');
    await loadAll();
  };

  if (loading) {
    return (
      <div className="flex min-h-[260px] items-center justify-center">
        <Spinner label="Carregando módulo de vendas..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedTabs items={tabs} value={tab} onChange={setTab} />
        <Button variant="secondary" size="sm" onClick={() => void loadAll()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
          Atualizar
        </Button>
      </div>

      <FloatingError message={error} onClose={() => setError(null)} />
      {feedback && (
        <Alert tone="success" title="Operação realizada">
          {feedback}
        </Alert>
      )}

      {tab === 'new' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Card>
              <Input
                label={
                  isMiniMarket
                    ? 'Buscar por código de barras, SKU ou nome'
                    : 'Buscar produto, variação, SKU ou código'
                }
                placeholder={
                  isMiniMarket
                    ? 'Digite ou leia o código de barras...'
                    : 'Ex.: Camiseta, 40, preto, SKU...'
                }
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
              />
            </Card>

            {filteredProducts.length === 0 ? (
              <EmptyState
                title="Nenhum produto encontrado"
                description="Cadastre produtos ativos em Produtos ou ajuste sua busca."
                action={
                  <Link
                    to={APP_ROUTES.products}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[#262A33] bg-[#14161B] px-5 text-sm font-medium text-[#F4F4F5] hover:border-[#363C49] transition-colors"
                  >
                    Ir para Produtos
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredProducts.map((product) => {
                  const pVars = variantsByProduct.get(product.id) ?? [];
                  return (
                    <Card key={product.id} className="flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-[#F4F4F5]">{product.name}</p>
                          <span className="shrink-0 text-sm font-semibold text-[#F4F4F5]">
                            {formatCentsToBrl(product.priceCents)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#9BA2B0]">
                          {product.sku ? `SKU: ${product.sku}` : 'Sem SKU'}
                          {product.barcode ? ` · Cód.: ${product.barcode}` : ''}
                        </p>
                        {product.trackInventory && pVars.length === 0 && (
                          <p className="mt-1 text-xs text-[#B5BAC4]">
                            Estoque: {formatQuantityBr(product.stockQuantity)}
                          </p>
                        )}
                      </div>

                      {pVars.length > 0 ? (
                        <div className="space-y-2 border-t border-[#262A33] pt-3">
                          <p className="text-xs text-[#9BA2B0]">Selecione uma variação:</p>
                          <div className="flex flex-wrap gap-2">
                            {pVars.map((variant) => (
                              <button
                                key={variant.id}
                                type="button"
                                onClick={() => addToCart(product, variant)}
                                disabled={!permissions.canCreateSales}
                                className="inline-flex min-h-[44px] items-center rounded-md border border-[#262A33] bg-[#0B0C0F] px-2.5 py-2 text-left text-xs text-[#F4F4F5] transition-colors hover:border-[#9BA2B0] disabled:opacity-50 cursor-pointer"
                              >
                                <span className="font-medium">{variant.label}</span>
                                <span className="ml-1.5 text-[#9BA2B0]">
                                  ({formatQuantityBr(variant.stockQuantity)})
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => addToCart(product, null)}
                          disabled={!permissions.canCreateSales}
                        >
                          <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          Adicionar
                        </Button>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <Card>
              <form onSubmit={handleCheckout} className="space-y-4">
                <div className="flex items-center justify-between border-b border-[#262A33] pb-3">
                  <h2 className="text-base font-semibold text-[#F4F4F5]">Resumo da venda</h2>
                  <span className="text-xs text-[#9BA2B0]">{cart.length} item(ns)</span>
                </div>

                {cart.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#9BA2B0]">
                    Adicione produtos ao lado para montar a venda.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {cart.map((line) => (
                      <div
                        key={line.key}
                        className="flex items-center justify-between gap-3 rounded-md border border-[#262A33] bg-[#0B0C0F] p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-[#F4F4F5]">
                            {line.productName}
                          </p>
                          {line.variantLabel && (
                            <p className="text-xs text-[#9BA2B0]">{line.variantLabel}</p>
                          )}
                          <p className="text-xs text-[#B5BAC4]">
                            {formatCentsToBrl(line.unitPriceCents)} un.
                          </p>
                        </div>

                        <input
                          type="number"
                          min="0.001"
                          step="any"
                          aria-label={`Quantidade de ${line.productName}`}
                          value={line.quantity}
                          onChange={(e) => updateCartQuantity(line.key, e.target.value)}
                          className="min-h-[44px] h-11 sm:h-10 sm:min-h-0 w-20 rounded-[10px] border border-[#262A33] bg-[#0B0C0F] px-2 text-right text-base sm:text-sm tabular-nums text-[#F4F4F5]"
                        />

                        <button
                          type="button"
                          onClick={() => removeFromCart(line.key)}
                          aria-label={`Remover ${line.productName}`}
                          className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-[10px] text-[#9BA2B0] hover:bg-[#191C22] hover:text-[#F87171] cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <Select
                  label="Cliente (opcional)"
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  options={[
                    { value: '', label: 'Consumidor não identificado' },
                    ...customers.map((c) => ({ value: c.id, label: c.fullName })),
                  ]}
                />

                <Select
                  label="Forma de pagamento registrada"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  options={PAYMENT_OPTIONS}
                  helperText="Apenas registro da forma de pagamento recebida. Nenhum dado de cartão é armazenado."
                />

                {permissions.canApplyDiscounts && (
                  <Input
                    label="Desconto (R$)"
                    placeholder="0,00"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    helperText="Permitido apenas para proprietário e gerente."
                  />
                )}

                <Input
                  label="Observações (opcional)"
                  placeholder="Informações úteis da venda..."
                  value={saleNotes}
                  onChange={(e) => setSaleNotes(e.target.value)}
                />

                <div className="space-y-1.5 border-t border-[#262A33] pt-3 text-sm">
                  <div className="flex justify-between text-[#B5BAC4]">
                    <span>Subtotal estimado</span>
                    <span>{formatCentsToBrl(subtotalCents)}</span>
                  </div>
                  {permissions.canApplyDiscounts && parsedDiscountCents > 0 && (
                    <div className="flex justify-between text-[#B5BAC4]">
                      <span>Desconto</span>
                      <span>- {formatCentsToBrl(parsedDiscountCents)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-semibold text-[#F4F4F5]">
                    <span>Total estimado</span>
                    <span>{formatCentsToBrl(estimatedTotalCents)}</span>
                  </div>
                  <p className="text-[11px] text-[#9BA2B0]">
                    Os preços e o total definitivo são recalculados no servidor ao confirmar.
                  </p>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={!permissions.canCreateSales || cart.length === 0 || submittingSale}
                  loading={submittingSale}
                >
                  Confirmar venda
                </Button>
              </form>
            </Card>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          {sales.length === 0 ? (
            <EmptyState
              title="Nenhuma venda registrada"
              description="As vendas concluídas aparecerão aqui com itens, pagamento e opção de estorno autorizado."
            />
          ) : (
            <div className="space-y-3">
              {sales.map((sale) => (
                <Card key={sale.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#F4F4F5]">
                        Venda #{sale.saleNumber}
                      </p>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs ${
                          sale.status === 'canceled'
                            ? 'border-red-500/40 text-red-300'
                            : 'border-[#9DB38F]/40 text-[#9DB38F]'
                        }`}
                      >
                        {SALE_STATUS_LABELS[sale.status]}
                      </span>
                      <span className="text-xs text-[#9BA2B0]">
                        {PAYMENT_METHOD_LABELS[sale.paymentMethod]}
                      </span>
                    </div>
                    <p className="text-xs text-[#B5BAC4]">
                      {sale.customerName ?? 'Consumidor não identificado'} ·{' '}
                      {formatDateTimeBr(sale.createdAt, timezone)} · {sale.items.length} item(ns)
                    </p>
                    {sale.canceledReason && (
                      <p className="text-xs text-red-300">Motivo: {sale.canceledReason}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <p className="text-base font-semibold text-[#F4F4F5]">
                      {formatCentsToBrl(sale.totalCents)}
                    </p>
                    <Button variant="secondary" size="sm" onClick={() => setSelectedSale(sale)}>
                      <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Detalhes
                    </Button>
                    {sale.status === 'completed' && permissions.canCancelOperations && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setCancelTarget(sale);
                          setCancelReason('');
                        }}
                      >
                        <XCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                        Cancelar
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'variants' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[#B5BAC4]">
              {isShoe
                ? 'Controle numeração, cor, modelo e estoque independente de cada par.'
                : isClothing
                  ? 'Controle tamanho, cor, modelo e estoque independente de cada peça.'
                  : 'Cadastre variações com SKU, código de barras e estoque próprio.'}
            </p>
            {permissions.canManageCatalog && (
              <Button size="sm" onClick={() => setVariantModalOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Nova variação
              </Button>
            )}
          </div>

          {variants.length === 0 ? (
            <EmptyState
              title="Nenhuma variação cadastrada"
              description="Crie variações vinculadas aos produtos ativos para controlar estoque por tamanho, cor ou numeração."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {variants.map((variant) => {
                const isLow = variant.stockQuantity <= variant.minStockQuantity;
                return (
                  <Card key={variant.id} className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#F4F4F5]">{variant.productName}</p>
                        <p className="text-xs text-[#B5BAC4]">{variant.label}</p>
                      </div>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs ${
                          isLow
                            ? 'border-amber-500/40 text-amber-300'
                            : 'border-[#262A33] text-[#B5BAC4]'
                        }`}
                      >
                        {formatQuantityBr(variant.stockQuantity)} un.
                      </span>
                    </div>

                    <p className="text-xs text-[#9BA2B0]">
                      {[
                        variant.size ? `Tam.: ${variant.size}` : null,
                        variant.color ? `Cor: ${variant.color}` : null,
                        variant.model ? `Mod.: ${variant.model}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Sem atributos extras'}
                    </p>
                    <p className="text-xs text-[#9BA2B0]">
                      {variant.sku ? `SKU: ${variant.sku}` : 'Sem SKU'}
                      {variant.barcode ? ` · Cód.: ${variant.barcode}` : ''}
                    </p>
                    {variant.priceOverrideCents !== null && (
                      <p className="text-xs text-[#F4F4F5]">
                        Preço específico: {formatCentsToBrl(variant.priceOverrideCents)}
                      </p>
                    )}

                    {permissions.canMoveInventory && (
                      <div className="pt-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="w-full"
                          onClick={() => {
                            setMovTarget(variant);
                            setMovType('in');
                            setMovQty('1');
                            setMovReason('');
                          }}
                        >
                          Movimentar estoque
                        </Button>
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal detalhes da venda */}
      <Modal
        open={Boolean(selectedSale)}
        onClose={() => setSelectedSale(null)}
        title={selectedSale ? `Venda #${selectedSale.saleNumber}` : 'Detalhes da venda'}
      >
        {selectedSale && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs text-[#B5BAC4]">
              <div>
                <p className="text-[#9BA2B0]">Cliente</p>
                <p className="text-[#F4F4F5]">
                  {selectedSale.customerName ?? 'Consumidor não identificado'}
                </p>
              </div>
              <div>
                <p className="text-[#9BA2B0]">Pagamento</p>
                <p className="text-[#F4F4F5]">
                  {PAYMENT_METHOD_LABELS[selectedSale.paymentMethod]}
                </p>
              </div>
              <div>
                <p className="text-[#9BA2B0]">Status</p>
                <p className="text-[#F4F4F5]">{SALE_STATUS_LABELS[selectedSale.status]}</p>
              </div>
              <div>
                <p className="text-[#9BA2B0]">Data</p>
                <p className="text-[#F4F4F5]">
                  {formatDateTimeBr(selectedSale.createdAt, timezone)}
                </p>
              </div>
            </div>

            <div className="space-y-2 border-t border-[#262A33] pt-3">
              {selectedSale.items.map((item) => (
                <div key={item.id} className="flex justify-between text-sm">
                  <span className="text-[#F4F4F5]">
                    {formatQuantityBr(item.quantity)}x {item.productName}
                    {item.variantLabel ? ` (${item.variantLabel})` : ''}
                  </span>
                  <span className="text-[#B5BAC4]">{formatCentsToBrl(item.lineTotalCents)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1 border-t border-[#262A33] pt-3 text-sm">
              <div className="flex justify-between text-[#B5BAC4]">
                <span>Subtotal</span>
                <span>{formatCentsToBrl(selectedSale.subtotalCents)}</span>
              </div>
              {selectedSale.discountCents > 0 && (
                <div className="flex justify-between text-[#B5BAC4]">
                  <span>Desconto</span>
                  <span>- {formatCentsToBrl(selectedSale.discountCents)}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold text-[#F4F4F5]">
                <span>Total</span>
                <span>{formatCentsToBrl(selectedSale.totalCents)}</span>
              </div>
            </div>

            {selectedSale.notes && (
              <p className="text-xs text-[#9BA2B0]">Observações: {selectedSale.notes}</p>
            )}
          </div>
        )}
      </Modal>

      {/* Modal cancelar venda */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        scrollable
        title={cancelTarget ? `Cancelar venda #${cancelTarget.saleNumber}` : 'Cancelar venda'}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setCancelTarget(null)}>
              Voltar
            </Button>
            <Button type="submit" form={cancelFormId} variant="danger" loading={cancelingSale}>
              Confirmar cancelamento
            </Button>
          </>
        }
      >
        <form id={cancelFormId} onSubmit={handleCancelSale} className="space-y-4">
          <Alert tone="warning" title="Estorno automático de estoque">
            O cancelamento estornará os itens vendidos no estoque e registrará a operação no histórico.
          </Alert>
          <Input
            label="Motivo do cancelamento"
            placeholder="Ex.: Desistência do cliente ou erro no lançamento"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            required
          />
        </form>
      </Modal>

      {/* Modal nova variação */}
      <Modal
        open={variantModalOpen}
        onClose={() => setVariantModalOpen(false)}
        scrollable
        title="Nova variação de produto"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setVariantModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" form={variantFormId} loading={savingVariant}>
              Salvar variação
            </Button>
          </>
        }
      >
        <form id={variantFormId} onSubmit={handleCreateVariant} className="space-y-4">
          <Select
            label="Produto"
            value={varProductId}
            onChange={(e) => setVarProductId(e.target.value)}
            options={[
              { value: '', label: 'Selecione um produto...' },
              ...products.map((p) => ({ value: p.id, label: p.name })),
            ]}
            required
          />
          <Input
            label="Identificação da variação"
            placeholder={isShoe ? 'Ex.: 40 · Preto' : 'Ex.: M · Azul Marinho'}
            value={varLabel}
            onChange={(e) => setVarLabel(e.target.value)}
            helperText="Se deixar vazio, será gerado a partir de tamanho, cor e modelo."
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label={isShoe ? 'Numeração' : 'Tamanho'}
              placeholder={isShoe ? '40' : 'M'}
              value={varSize}
              onChange={(e) => setVarSize(e.target.value)}
            />
            <Input
              label="Cor"
              placeholder="Preto"
              value={varColor}
              onChange={(e) => setVarColor(e.target.value)}
            />
            <Input
              label="Modelo"
              placeholder="Casual"
              value={varModel}
              onChange={(e) => setVarModel(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="SKU (opcional)"
              value={varSku}
              onChange={(e) => setVarSku(e.target.value)}
            />
            <Input
              label="Código de barras (opcional)"
              value={varBarcode}
              onChange={(e) => setVarBarcode(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Preço específico (R$)"
              placeholder="Opcional"
              value={varPriceOverride}
              onChange={(e) => setVarPriceOverride(e.target.value)}
            />
            <Input
              label="Estoque inicial"
              value={varInitialStock}
              onChange={(e) => setVarInitialStock(e.target.value)}
            />
            <Input
              label="Estoque mínimo"
              value={varMinStock}
              onChange={(e) => setVarMinStock(e.target.value)}
            />
          </div>
        </form>
      </Modal>

      {/* Modal movimentar estoque de variação */}
      <Modal
        open={Boolean(movTarget)}
        onClose={() => setMovTarget(null)}
        scrollable
        title={movTarget ? `Estoque: ${movTarget.label}` : 'Movimentar estoque'}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setMovTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" form={moveFormId} loading={savingMov}>
              Registrar movimentação
            </Button>
          </>
        }
      >
        <form id={moveFormId} onSubmit={handleMoveVariantStock} className="space-y-4">
          <Select
            label="Tipo de movimentação"
            value={movType}
            onChange={(e) => setMovType(e.target.value as StockMovementType)}
            options={MOVEMENT_OPTIONS}
          />
          <Input
            label={movType === 'adjustment' ? 'Saldo contado' : 'Quantidade'}
            value={movQty}
            onChange={(e) => setMovQty(e.target.value)}
            required
          />
          <Input
            label="Motivo"
            placeholder="Ex.: Reposição de fornecedor ou inventário"
            value={movReason}
            onChange={(e) => setMovReason(e.target.value)}
            required
          />
        </form>
      </Modal>
    </div>
  );
}

export function SalesPage() {
  const { supabaseStatus } = useAuth();
  const { activeBusiness, loading, switchVersion } = useActiveBusiness();

  return (
    <AppShell title="Vendas e PDV" breadcrumb="Operação / Vendas">
      <PageMeta
        title="Vendas e PDV | BREVIO"
        description="Registro de vendas, leitura por SKU ou código de barras e grade de variações."
        canonicalPath={APP_ROUTES.sales}
        noindex={true}
      />

      {!supabaseStatus.configured ? (
        <Alert tone="warning" title="Banco de dados não conectado neste ambiente">
          A operação de vendas depende da conexão real com o Supabase e das migrations das Etapas F4 e F5 aplicadas.
        </Alert>
      ) : loading ? (
        <div className="flex min-h-[260px] items-center justify-center">
          <Spinner label="Carregando estabelecimento ativo..." />
        </div>
      ) : !activeBusiness ? (
        <EmptyState
          title="Nenhum estabelecimento ativo"
          description="Selecione ou cadastre um estabelecimento para acessar o módulo de vendas."
        />
      ) : (
        <SalesWorkspace
          key={`${activeBusiness.id}:${switchVersion}`}
          businessId={activeBusiness.id}
          segmentSlug={activeBusiness.segmentSlug}
          timezone={activeBusiness.timezone || 'America/Sao_Paulo'}
        />
      )}
    </AppShell>
  );
}
