import { useCallback, useEffect, useRef, useState } from 'react';
import { listBusinessCategories } from '@/src/services/catalog/catalogCategoriesService';
import { listBusinessServices } from '@/src/services/catalog/servicesService';
import { listBusinessProducts } from '@/src/services/catalog/productsService';
import { listInventoryMovements } from '@/src/services/inventory/inventoryService';
import type {
  CatalogCategoryRecord,
  CatalogCategoryScope,
  CatalogStatusFilter,
  InventoryMovementRecord,
  ProductRecord,
  ServiceRecord,
  StockFilter,
  StockMovementType,
} from '@/src/types/domain';

export function useCategoriesList(params: {
  businessId: string | null;
  enabled: boolean;
  pageSize?: number;
}) {
  const { businessId, enabled, pageSize = 20 } = params;
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [scopeFilter, setScopeFilterState] = useState<'all' | CatalogCategoryScope>('all');
  const [statusFilter, setStatusFilterState] = useState<CatalogStatusFilter>('active');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<CatalogCategoryRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchItems = useCallback(async () => {
    const requestId = ++requestSeqRef.current;
    if (!enabled || !businessId) {
      setItems([]);
      setTotalCount(0);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const result = await listBusinessCategories({
      businessId,
      search: appliedSearch,
      scope: scopeFilter,
      status: statusFilter,
      page,
      pageSize,
    });

    if (requestId !== requestSeqRef.current) return;

    if (!result.ok || !result.data) {
      setItems([]);
      setTotalCount(0);
      setError(result.error ?? 'Não foi possível carregar as categorias.');
      setLoading(false);
      return;
    }

    setItems(result.data.items);
    setTotalCount(result.data.totalCount);
    setError(null);
    setLoading(false);
  }, [enabled, businessId, appliedSearch, scopeFilter, statusFilter, page, pageSize]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  return {
    items,
    totalCount,
    page,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    loading,
    error,
    searchInput,
    appliedSearch,
    scopeFilter,
    statusFilter,
    setSearchInput,
    submitSearchNow: () => {
      setAppliedSearch(searchInput.trim());
      setPage(1);
    },
    setScopeFilter: (next: 'all' | CatalogCategoryScope) => {
      setScopeFilterState(next);
      setPage(1);
    },
    setStatusFilter: (next: CatalogStatusFilter) => {
      setStatusFilterState(next);
      setPage(1);
    },
    setPage,
    refresh: fetchItems,
  };
}

export function useCategoryOptions(params: {
  businessId: string | null;
  scope: 'service' | 'product';
  enabled: boolean;
}) {
  const { businessId, scope, enabled } = params;
  const [options, setOptions] = useState<CatalogCategoryRecord[]>([]);

  const load = useCallback(async () => {
    if (!enabled || !businessId) {
      setOptions([]);
      return;
    }
    const result = await listBusinessCategories({
      businessId,
      scope,
      status: 'active',
      page: 1,
      pageSize: 50,
    });
    if (result.ok && result.data) {
      setOptions(result.data.items);
    }
  }, [enabled, businessId, scope]);

  useEffect(() => {
    void load();
  }, [load]);

  return { options, reloadCategories: load };
}

export function useServicesList(params: {
  businessId: string | null;
  enabled: boolean;
  pageSize?: number;
}) {
  const { businessId, enabled, pageSize = 20 } = params;
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [categoryId, setCategoryIdState] = useState('');
  const [statusFilter, setStatusFilterState] = useState<CatalogStatusFilter>('active');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<ServiceRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchItems = useCallback(async () => {
    const requestId = ++requestSeqRef.current;
    if (!enabled || !businessId) {
      setItems([]);
      setTotalCount(0);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const result = await listBusinessServices({
      businessId,
      search: appliedSearch,
      categoryId: categoryId || null,
      status: statusFilter,
      page,
      pageSize,
    });

    if (requestId !== requestSeqRef.current) return;

    if (!result.ok || !result.data) {
      setItems([]);
      setTotalCount(0);
      setError(result.error ?? 'Não foi possível carregar os serviços.');
      setLoading(false);
      return;
    }

    setItems(result.data.items);
    setTotalCount(result.data.totalCount);
    setError(null);
    setLoading(false);
  }, [enabled, businessId, appliedSearch, categoryId, statusFilter, page, pageSize]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  return {
    items,
    totalCount,
    page,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    loading,
    error,
    searchInput,
    appliedSearch,
    categoryId,
    statusFilter,
    setSearchInput,
    submitSearchNow: () => {
      setAppliedSearch(searchInput.trim());
      setPage(1);
    },
    setCategoryId: (next: string) => {
      setCategoryIdState(next);
      setPage(1);
    },
    setStatusFilter: (next: CatalogStatusFilter) => {
      setStatusFilterState(next);
      setPage(1);
    },
    setPage,
    refresh: fetchItems,
  };
}

export function useProductsList(params: {
  businessId: string | null;
  enabled: boolean;
  defaultStockFilter?: StockFilter;
  pageSize?: number;
}) {
  const { businessId, enabled, defaultStockFilter = 'all', pageSize = 20 } = params;
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [categoryId, setCategoryIdState] = useState('');
  const [statusFilter, setStatusFilterState] = useState<CatalogStatusFilter>('active');
  const [stockFilter, setStockFilterState] = useState<StockFilter>(defaultStockFilter);
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<ProductRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchItems = useCallback(async () => {
    const requestId = ++requestSeqRef.current;
    if (!enabled || !businessId) {
      setItems([]);
      setTotalCount(0);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const result = await listBusinessProducts({
      businessId,
      search: appliedSearch,
      categoryId: categoryId || null,
      status: statusFilter,
      stockFilter,
      page,
      pageSize,
    });

    if (requestId !== requestSeqRef.current) return;

    if (!result.ok || !result.data) {
      setItems([]);
      setTotalCount(0);
      setError(result.error ?? 'Não foi possível carregar os produtos.');
      setLoading(false);
      return;
    }

    setItems(result.data.items);
    setTotalCount(result.data.totalCount);
    setError(null);
    setLoading(false);
  }, [enabled, businessId, appliedSearch, categoryId, statusFilter, stockFilter, page, pageSize]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  return {
    items,
    totalCount,
    page,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    loading,
    error,
    searchInput,
    appliedSearch,
    categoryId,
    statusFilter,
    stockFilter,
    setSearchInput,
    submitSearchNow: () => {
      setAppliedSearch(searchInput.trim());
      setPage(1);
    },
    setCategoryId: (next: string) => {
      setCategoryIdState(next);
      setPage(1);
    },
    setStatusFilter: (next: CatalogStatusFilter) => {
      setStatusFilterState(next);
      setPage(1);
    },
    setStockFilter: (next: StockFilter) => {
      setStockFilterState(next);
      setPage(1);
    },
    setPage,
    refresh: fetchItems,
  };
}

export function useInventoryMovements(params: {
  businessId: string | null;
  enabled: boolean;
  initialProductId?: string;
  pageSize?: number;
}) {
  const { businessId, enabled, initialProductId = '', pageSize = 20 } = params;
  const [productId, setProductIdState] = useState(initialProductId);
  const [movementType, setMovementTypeState] = useState<'all' | StockMovementType>('all');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<InventoryMovementRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const fetchItems = useCallback(async () => {
    const requestId = ++requestSeqRef.current;
    if (!enabled || !businessId) {
      setItems([]);
      setTotalCount(0);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const result = await listInventoryMovements({
      businessId,
      productId: productId || null,
      movementType,
      page,
      pageSize,
    });

    if (requestId !== requestSeqRef.current) return;

    if (!result.ok || !result.data) {
      setItems([]);
      setTotalCount(0);
      setError(result.error ?? 'Não foi possível carregar as movimentações.');
      setLoading(false);
      return;
    }

    setItems(result.data.items);
    setTotalCount(result.data.totalCount);
    setError(null);
    setLoading(false);
  }, [enabled, businessId, productId, movementType, page, pageSize]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  return {
    items,
    totalCount,
    page,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    loading,
    error,
    productId,
    movementType,
    setProductId: (next: string) => {
      setProductIdState(next);
      setPage(1);
    },
    setMovementType: (next: 'all' | StockMovementType) => {
      setMovementTypeState(next);
      setPage(1);
    },
    setPage,
    refresh: fetchItems,
  };
}
