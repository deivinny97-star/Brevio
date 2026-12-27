import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Check, ChevronDown, Plus, Store } from 'lucide-react';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { useAuth } from '@/src/hooks/useAuth';
import { BUSINESS_ROLE_LABELS } from '@/src/types/domain';
import { APP_ROUTES } from '@/src/types/routes';
import { cn } from '@/src/lib/cn';

export function BusinessSwitcher({ onNavigate }: { onNavigate?: () => void }) {
  const navigate = useNavigate();
  const { supabaseStatus } = useAuth();
  const { businesses, activeBusiness, loading, error, switchBusiness } = useActiveBusiness();
  const [open, setOpen] = useState(false);

  const handleSelect = (businessId: string) => {
    const ok = switchBusiness(businessId);
    if (ok) {
      setOpen(false);
      onNavigate?.();
    }
  };

  if (!supabaseStatus.configured) {
    return (
      <div className="mb-5 rounded-[10px] border border-[#262A33] bg-[#14161B] px-3 py-2.5">
        <p className="text-xs text-[#9BA2B0]">Estabelecimento ativo</p>
        <p className="mt-1 text-xs font-medium text-[#B5BAC4]">Aguardando conexão Supabase</p>
      </div>
    );
  }

  if (loading && businesses.length === 0) {
    return (
      <div className="mb-5 rounded-[10px] border border-[#262A33] bg-[#14161B] px-3 py-3" aria-busy="true">
        <p className="text-xs text-[#9BA2B0]">Carregando estabelecimentos...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mb-5 rounded-[10px] border border-[#F87171]/35 bg-[#F87171]/10 px-3 py-2.5">
        <p className="text-xs font-medium text-[#F4F4F5]">Estabelecimentos</p>
        <p className="mt-1 text-xs text-[#B5BAC4]">Falha ao sincronizar lista.</p>
        <Link
          to={APP_ROUTES.businesses}
          onClick={onNavigate}
          className="mt-2 inline-block text-xs font-medium text-[#F4F4F5] underline underline-offset-2"
        >
          Tentar novamente
        </Link>
      </div>
    );
  }

  if (!activeBusiness) {
    return (
      <div className="mb-5 rounded-[10px] border border-dashed border-[#262A33] bg-[#14161B] px-3 py-3">
        <p className="text-xs text-[#9BA2B0]">Nenhum estabelecimento ativo</p>
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            navigate(APP_ROUTES.onboardingSegment);
          }}
          className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-[#F4F4F5] hover:text-[#E4E4E7] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5 text-[#9DB38F]" aria-hidden="true" />
          Criar estabelecimento
        </button>
      </div>
    );
  }

  return (
    <div className="mb-5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Alternar estabelecimento ativo"
        className="flex min-h-[56px] w-full items-center justify-between gap-2 rounded-[10px] border border-[#262A33] bg-[#14161B] px-3 py-2.5 text-left transition-colors hover:border-[#363C49] hover:bg-[#191C22] cursor-pointer"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] text-[#9BA2B0]">
            <Store className="h-3 w-3 shrink-0 text-[#9DB38F]" aria-hidden="true" />
            <span className="truncate">{activeBusiness.segmentName}</span>
          </div>
          <p className="mt-0.5 truncate text-sm font-semibold text-[#F4F4F5]">
            {activeBusiness.name}
          </p>
          <p className="mt-0.5 text-[11px] text-[#B5BAC4]">
            {BUSINESS_ROLE_LABELS[activeBusiness.role]}
            {!activeBusiness.isActive ? ' · Arquivado' : ''}
          </p>
        </div>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-[#B5BAC4] transition-transform duration-150',
            open && 'rotate-180'
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          className="mt-2 rounded-[10px] border border-[#262A33] bg-[#191C22] p-1.5 shadow-lg"
          role="listbox"
          aria-label="Estabelecimentos autorizados"
        >
          {businesses.map((biz) => {
            const selected = biz.id === activeBusiness.id;
            return (
              <button
                key={biz.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => handleSelect(biz.id)}
                className={cn(
                  'flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                  selected
                    ? 'bg-[#262A33]/70 text-[#F4F4F5]'
                    : 'text-[#B5BAC4] hover:bg-[#14161B] hover:text-[#F4F4F5]'
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{biz.name}</p>
                  <p className="truncate text-[11px] text-[#9BA2B0]">
                    {biz.segmentName} · {BUSINESS_ROLE_LABELS[biz.role]}
                    {!biz.isActive ? ' · Arquivado' : ''}
                  </p>
                </div>
                {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#9DB38F]" aria-hidden="true" />}
              </button>
            );
          })}

          <div className="mt-1.5 border-t border-[#262A33] pt-1.5 flex flex-col gap-0.5">
            <Link
              to={APP_ROUTES.businesses}
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex min-h-[40px] items-center gap-2 rounded-[8px] px-2.5 py-2 text-xs text-[#B5BAC4] hover:bg-[#14161B] hover:text-[#F4F4F5]"
            >
              <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Gerenciar estabelecimentos</span>
            </Link>
            <Link
              to={APP_ROUTES.onboardingSegment}
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex min-h-[40px] items-center gap-2 rounded-[8px] px-2.5 py-2 text-xs font-medium text-[#F4F4F5] hover:bg-[#14161B]"
            >
              <Plus className="h-3.5 w-3.5 shrink-0 text-[#9DB38F]" aria-hidden="true" />
              <span>Novo estabelecimento</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
