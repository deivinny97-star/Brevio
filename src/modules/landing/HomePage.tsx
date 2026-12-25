import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Layers, Lock } from 'lucide-react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { MobileStickyCta } from '@/src/components/layout/MobileStickyCta';
import { SegmentIcon } from '@/src/components/layout/SegmentIcon';
import { PageMeta } from '@/src/components/seo/PageMeta';
import { Button } from '@/src/components/ui';
import { FaqSection } from './FaqSection';
import { SEGMENT_REGISTRY } from '@/src/segments/registry';
import { useAuth } from '@/src/hooks/useAuth';
import { trackClickCta, trackClickSignup } from '@/src/services/analytics/ga4';
import { APP_ROUTES } from '@/src/types/routes';
import type { SegmentSlug } from '@/src/types/domain';

const HERO_IMAGE = '/images/hero-brevio-architecture.webp';
const SERVICES_IMAGE = '/images/showcase-services-studio.webp';
const COMMERCE_IMAGE = '/images/showcase-commerce-space.webp';

export function HomePage() {
  const navigate = useNavigate();
  const { setSelectedSegmentSlug } = useAuth();
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [servicesImgFailed, setServicesImgFailed] = useState(false);
  const [commerceImgFailed, setCommerceImgFailed] = useState(false);

  const handleChooseSegment = (slug: SegmentSlug) => {
    setSelectedSegmentSlug(slug);
    navigate(APP_ROUTES.onboardingBusiness);
  };

  return (
    <div className="min-h-screen bg-[#101114] text-[#F4F4F5] flex flex-col">
      <PageMeta
        title="BREVIO — Gestão Empresarial Multissegmento"
        description="Plataforma SaaS de gestão empresarial moderna, segura e adaptada ao tipo do seu negócio. Organize clientes, equipe, serviços, produtos e financeiro."
        canonicalPath={APP_ROUTES.home}
      />
      <PublicHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative w-full overflow-hidden border-b border-[#292E38]">
          <div className="absolute inset-0">
            {!heroImgFailed ? (
              <img
                src={HERO_IMAGE}
                alt="Arquitetura minimalista em alumínio escovado e vidro escuro representando precisão tecnológica"
                width={1376}
                height={768}
                fetchPriority="high"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="h-full w-full object-cover object-center opacity-70"
              />
            ) : (
              <div className="h-full w-full bg-gradient-to-br from-[#191C22] via-[#101114] to-[#0B0C0E]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#101114] via-[#101114]/88 to-[#101114]/35" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101114] via-transparent to-[#101114]/40" />
          </div>

          <div className="relative mx-auto flex min-h-[600px] max-w-[1200px] flex-col justify-center px-6 py-20 lg:min-h-[680px] lg:py-28">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#B5BAC4]">
                Software de gestão por assinatura · Feito para diferentes segmentos
              </p>

              <h1 className="mt-5 font-display text-[clamp(2.35rem,4.5vw,3.9rem)] font-semibold leading-[1.08] tracking-[-0.03em] text-[#F4F4F5] [text-wrap:balance]">
                Gestão clara e precisa para o seu negócio.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-[1.68] text-[#B5BAC4] lg:text-[17px]">
                Uma única plataforma que identifica o perfil do seu estabelecimento e organiza
                clientes, equipe, serviços, produtos e financeiro sem complexidade técnica.
              </p>

              <div className="mt-10 flex flex-wrap items-center gap-4">
                <Button
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  onClick={() => {
                    trackClickSignup(APP_ROUTES.home, 'hero');
                    navigate(APP_ROUTES.register);
                  }}
                >
                  Criar conta
                </Button>
                <Link
                  to={APP_ROUTES.plans}
                  onClick={() => trackClickCta(APP_ROUTES.home, 'hero_secondary', APP_ROUTES.plans)}
                  className="inline-flex h-12 items-center px-3 text-sm font-medium text-[#B5BAC4] hover:text-[#F4F4F5] transition-colors whitespace-nowrap"
                >
                  Ver estrutura de planos
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* How the platform adapts */}
        <section className="mx-auto max-w-[1200px] px-6 py-24">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#F4F4F5] sm:text-3xl [text-wrap:balance]">
              Uma base sólida. A experiência do seu setor.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#B5BAC4] sm:text-base">
              Você escolhe o tipo de estabelecimento no primeiro acesso. A interface se adapta ao seu
              fluxo diário, preservando simplicidade para quem opera o negócio.
            </p>
          </div>

          <div className="mt-14 grid gap-6 lg:grid-cols-12 lg:items-stretch">
            <article className="group flex flex-col overflow-hidden rounded-lg border border-[#292E38] bg-[#191C22] lg:col-span-7">
              <div className="relative h-64 w-full overflow-hidden bg-[#101114] sm:h-72">
                {!servicesImgFailed ? (
                  <img
                    src={SERVICES_IMAGE}
                    alt="Ambiente minimalista de atendimento com balcão escuro e tablet de gestão"
                    width={1200}
                    height={896}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setServicesImgFailed(true)}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#15181E] text-[#8E95A2]">
                    Estúdio de atendimento
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#191C22] via-transparent to-transparent" />
              </div>
              <div className="flex flex-1 flex-col justify-between p-7">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#F4F4F5]">
                    Atendimento, agenda e relacionamento
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4]">
                    Organize horários, equipes, clientes recorrentes e fila de execução em telas
                    objetivas para barbearias, salões, clínicas de estética, pet shops e lava-jatos.
                  </p>
                </div>
                <p className="mt-6 text-xs text-[#8E95A2]">
                  Serviços · Profissionais · Histórico por cliente
                </p>
              </div>
            </article>

            <article className="group flex flex-col overflow-hidden rounded-lg border border-[#292E38] bg-[#191C22] lg:col-span-5">
              <div className="relative h-64 w-full overflow-hidden bg-[#101114] sm:h-72">
                {!commerceImgFailed ? (
                  <img
                    src={COMMERCE_IMAGE}
                    alt="Balcão contemporâneo em pedra escura e aço escovado"
                    width={1200}
                    height={896}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setCommerceImgFailed(true)}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#15181E] text-[#8E95A2]">
                    Operação comercial
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#191C22] via-transparent to-transparent" />
              </div>
              <div className="flex flex-1 flex-col justify-between p-7">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#F4F4F5]">
                    Estoque, balcão e ordens de serviço
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4]">
                    Estruturas preparadas para varejo, oficinas mecânicas, restaurantes, pizzarias e
                    lanchonetes com foco em rapidez operacional.
                  </p>
                </div>
                <p className="mt-6 text-xs text-[#8E95A2]">
                  Produtos · Pedidos · Controle financeiro
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* 12 Segments directory */}
        <section id="segmentos" className="border-t border-[#292E38] bg-[#101114]">
          <div className="mx-auto max-w-[1200px] px-6 py-24">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#F4F4F5] sm:text-3xl">
                  Escolha o segmento do seu negócio
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4]">
                  Selecione abaixo para iniciar a configuração do seu estabelecimento.
                </p>
              </div>
              <Link
                to={APP_ROUTES.onboardingSegment}
                className="text-sm font-medium text-[#B5BAC4] hover:text-[#F4F4F5] transition-colors whitespace-nowrap"
              >
                Abrir seletor completo
              </Link>
            </div>

            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SEGMENT_REGISTRY.map((segment) => (
                <button
                  key={segment.slug}
                  type="button"
                  onClick={() => handleChooseSegment(segment.slug)}
                  className="group flex flex-col items-start rounded-lg border border-[#292E38] bg-[#191C22] p-6 text-left transition-colors duration-150 hover:border-[#3A414E] hover:bg-[#1E222A] cursor-pointer"
                >
                  <div className="flex w-full items-center justify-between gap-3">
                    <SegmentIcon
                      iconKey={segment.iconKey}
                      className="h-5 w-5 text-[#B5BAC4] group-hover:text-[#F4F4F5] transition-colors"
                    />
                    <ArrowRight
                      className="h-4 w-4 text-[#8E95A2] opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mt-5 font-display text-base font-semibold text-[#F4F4F5]">
                    {segment.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#B5BAC4]">
                    {segment.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Architecture & Security foundation */}
        <section className="border-t border-[#292E38] bg-[#101114]">
          <div className="mx-auto max-w-[1200px] px-6 py-24">
            <div className="grid gap-10 md:grid-cols-3">
              <div>
                <Lock className="h-5 w-5 text-[#B5BAC4]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-base font-semibold text-[#F4F4F5]">
                  Isolamento de dados por estabelecimento
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B5BAC4]">
                  Regras de segurança aplicadas diretamente no banco de dados (Row Level Security),
                  garantindo que cada empresa acesse apenas suas próprias informações.
                </p>
              </div>
              <div>
                <ShieldCheck className="h-5 w-5 text-[#B5BAC4]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-base font-semibold text-[#F4F4F5]">
                  Privacidade e auditoria
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B5BAC4]">
                  Estrutura alinhada aos princípios da LGPD, com registro de ações administrativas
                  relevantes e controle de papéis entre proprietário, gerente e equipe.
                </p>
              </div>
              <div>
                <Layers className="h-5 w-5 text-[#B5BAC4]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-base font-semibold text-[#F4F4F5]">
                  Arquitetura preparada para evoluir
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B5BAC4]">
                  Núcleo único e modular pronto para receber múltiplos estabelecimentos por conta e
                  cobrança recorrente segura em etapas futuras.
                </p>
              </div>
            </div>

            <div className="mt-16 flex flex-col items-start justify-between gap-6 border-t border-[#292E38] pt-12 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#F4F4F5]">
                  Explore a base visual e técnica
                </h3>
                <p className="mt-1 text-sm text-[#B5BAC4]">
                  Consulte os componentes reutilizáveis do Design System BREVIO.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="secondary" onClick={() => navigate(APP_ROUTES.designSystem)}>
                  Abrir Design System
                </Button>
                <Button
                  onClick={() => {
                    trackClickSignup(APP_ROUTES.home, 'bottom_cta');
                    navigate(APP_ROUTES.register);
                  }}
                >
                  Iniciar configuração
                </Button>
              </div>
            </div>
          </div>
        </section>

        <FaqSection />
      </main>

      <MobileStickyCta label="Criar conta" to={APP_ROUTES.register} />
      <PublicFooter />
    </div>
  );
}
