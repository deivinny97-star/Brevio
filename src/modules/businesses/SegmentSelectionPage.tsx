import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { SegmentIcon } from '@/src/components/layout/SegmentIcon';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Button, Input } from '@/src/components/ui';
import { SEGMENT_REGISTRY } from '@/src/segments/registry';
import { useAuth } from '@/src/hooks/useAuth';
import { APP_ROUTES } from '@/src/types/routes';
import { cn } from '@/src/lib/cn';

export function SegmentSelectionPage() {
  const navigate = useNavigate();
  const { selectedSegmentSlug, setSelectedSegmentSlug } = useAuth();
  const [query, setQuery] = useState('');

  const filtered = SEGMENT_REGISTRY.filter((seg) => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return true;
    return (
      seg.name.toLowerCase().includes(normalized) ||
      seg.description.toLowerCase().includes(normalized)
    );
  });

  const handleContinue = () => {
    if (!selectedSegmentSlug) return;
    navigate(APP_ROUTES.onboardingBusiness);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0C0F] text-[#F4F4F5]">
      <PageMeta
        title="Selecionar segmento — BREVIO"
        description="Escolha o segmento do seu estabelecimento para adaptar a navegação da plataforma."
        noindex={true}
        canonicalPath={APP_ROUTES.onboardingSegment}
      />
      <PublicHeader />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-16">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#9BA2B0]">Etapa 1 de 2 · Configuração inicial</p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              Qual é o segmento do seu estabelecimento?
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4]">
              A BREVIO carrega automaticamente os menus e fluxos mais adequados para o seu tipo de
              operação.
            </p>
          </div>

          <div className="w-full md:w-72">
            <Input
              type="search"
              placeholder="Buscar segmento..."
              aria-label="Buscar segmento"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((segment) => {
            const selected = selectedSegmentSlug === segment.slug;
            return (
              <button
                key={segment.slug}
                type="button"
                onClick={() => setSelectedSegmentSlug(segment.slug)}
                aria-pressed={selected}
                className={cn(
                  'flex flex-col items-start rounded-xl border p-5 sm:p-6 text-left transition-colors duration-150 cursor-pointer',
                  selected
                    ? 'border-[#B5BAC4] bg-[#191C22]'
                    : 'border-[#262A33] bg-[#191C22] hover:border-[#363C49] hover:bg-[#191C22]'
                )}
              >
                <div className="flex w-full items-center justify-between gap-3">
                  <SegmentIcon iconKey={segment.iconKey} className="h-5 w-5 text-[#F4F4F5]" />
                  {selected && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#F4F4F5]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Selecionado
                    </span>
                  )}
                </div>
                <h2 className="mt-5 font-display text-base font-semibold text-[#F4F4F5]">
                  {segment.name}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#B5BAC4]">{segment.description}</p>
              </button>
            );
          })}
        </div>

        {filtered.length === 0 && (
          <p className="mt-12 text-center text-sm text-[#9BA2B0]">
            Nenhum segmento encontrado para "{query}".
          </p>
        )}

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[#262A33] pt-8">
          <p className="text-sm text-[#9BA2B0]">
            Você poderá cadastrar outros estabelecimentos em segmentos diferentes no futuro.
          </p>
          <Button
            size="lg"
            disabled={!selectedSegmentSlug}
            rightIcon={<ArrowRight className="h-4 w-4" />}
            onClick={handleContinue}
          >
            Continuar para cadastro
          </Button>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
