import { useCallback, useEffect, useRef, useState } from 'react';
import { listBusinessCustomers } from '@/src/services/customers/customersService';
import type { CustomerRecord, CustomerStatusFilter } from '@/src/types/domain';

export function useCustomersList(params: {
  businessId: string | null;
  enabled: boolean;
  pageSize?: number;
}) {
  const { businessId, enabled, pageSize = 20 } = params;

  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [statusFilter, setStatusFilterState] = useState<CustomerStatusFilter>('active');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<CustomerRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);

  // Debounce leve para evitar excesso de requisições enquanto o usuário digita
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchCustomers = useCallback(async () => {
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

    const result = await listBusinessCustomers({
      businessId,
      search: appliedSearch,
      status: statusFilter,
      page,
      pageSize,
    });

    // Evita race condition se o usuário trocou de estabelecimento ou filtro antes da resposta
    if (requestId !== requestSeqRef.current) {
      return;
    }

    if (!result.ok || !result.data) {
      setItems([]);
      setTotalCount(0);
      setError(result.error ?? 'Não foi possível carregar os clientes.');
      setLoading(false);
      return;
    }

    setItems(result.data.items);
    setTotalCount(result.data.totalCount);
    setError(null);
    setLoading(false);
  }, [enabled, businessId, appliedSearch, statusFilter, page, pageSize]);

  useEffect(() => {
    void fetchCustomers();
  }, [fetchCustomers]);

  const setStatusFilter = useCallback((next: CustomerStatusFilter) => {
    setStatusFilterState(next);
    setPage(1);
  }, []);

  const submitSearchNow = useCallback(() => {
    setAppliedSearch(searchInput.trim());
    setPage(1);
  }, [searchInput]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return {
    items,
    totalCount,
    page,
    pageSize,
    totalPages,
    loading,
    error,
    searchInput,
    appliedSearch,
    statusFilter,
    setSearchInput,
    submitSearchNow,
    setStatusFilter,
    setPage,
    refresh: fetchCustomers,
  };
}
