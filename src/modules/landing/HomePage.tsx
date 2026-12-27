import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { MobileStickyCta } from '@/src/components/layout/MobileStickyCta';
import { PageMeta } from '@/src/components/seo/PageMeta';
import {
  FeaturesBentoSection,
  HeroGlassObjects,
  HowItWorksSection,
  PhoneMockup3D,
  PricingSection,
  SegmentsMarquee,
  TrueFactsSection,
} from '@/src/components/public';
import { FaqSection } from './FaqSection';
import { useAuth } from '@/src/hooks/useAuth';
import { trackClickCta, trackClickSignup } from '@/src/services/analytics/ga4';
import { APP_ROUTES } from '@/src/types/routes';
import type { SegmentSlug } from '@/src/types/domain';

function computeInitialFlatFallback(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  if (window.innerWidth <= 480) return true;
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2) {
    return true;
  }
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) {
    return true;
  }
  return false;
}

export function HomePage() {
  const navigate = useNavigate();
  const { setSelectedSegmentSlug } = useAuth();
  const rootRef = useRef<HTMLDivElement>(null);
  const [flatPhone, setFlatPhone] = useState<boolean>(computeInitialFlatFallback);
  const [activeStoryStep, setActiveStoryStep] = useState(0);

  useEffect(() => {
    const updateFlat = () => setFlatPhone(computeInitialFlatFallback());
    updateFlat();
    window.addEventListener('resize', updateFlat, { passive: true });
    return () => window.removeEventListener('resize', updateFlat);
  }, []);

  // Carrega o controlador de animação por importação dinâmica apenas nas rotas públicas.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let cancelled = false;
    let teardown: (() => void) | undefined;

    void import('@/src/components/public/publicMotion').then(({ initPublicMotion }) => {
      if (cancelled || !rootRef.current) return;
      teardown = initPublicMotion({
        root: rootRef.current,
        onActiveStepChange: setActiveStoryStep,
      });
    });

    return () => {
      cancelled = true;
      teardown?.();
    };
  }, []);

  const handleChooseSegment = (slug: SegmentSlug) => {
    setSelectedSegmentSlug(slug);
    navigate(APP_ROUTES.onboardingBusiness);
  };

  return (
    <div ref={rootRef} className="brevio-public flex min-h-screen flex-col bg-[#0B0C0F] text-[#F4F4F5]">
      <PageMeta
        title="BREVIO — Gestão Empresarial Multissegmento"
        description="Agenda, estoque e vendas num só lugar. Plataforma de gestão feita para pequenos negócios pelo celular ou computador."
        canonicalPath={APP_ROUTES.home}
      />

      <PublicHeader />

      <main className="flex-1">
        {/* 2. HERO */}
        <section className="relative overflow-hidden pb-10 pt-8 sm:pb-20 sm:pt-14 lg:pb-28 lg:pt-20">
          <div className="pub-grid-backdrop pointer-events-none absolute inset-0" aria-hidden="true" />
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(244,244,245,0.08),transparent_72%)]"
            aria-hidden="true"
          />

          <div className="relative mx-auto grid max-w-[1200px] items-center gap-8 px-5 sm:gap-12 sm:px-6 lg:grid-cols-12 lg:gap-10">
            <div className="relative z-10 lg:col-span-7">
              <p className="text-sm font-medium text-[#9DB38F]">
                Feito para pequenos negócios no Brasil
              </p>

              {/* Título e botão principal ficam visíveis imediatamente (sem esperar animação) */}
              <h1 className="pub-title-gradient mt-3 text-[clamp(2.3rem,6vw,4.5rem)] font-semibold leading-[1.03] tracking-[-0.035em] [text-wrap:balance]">
                Agenda, estoque e vendas. Num só{' '}
                <span className="pub-serif text-[1.08em]">lugar</span>.
              </h1>

              <p className="mt-4 max-w-xl text-base leading-[1.6] text-[#B5BAC4] sm:mt-6 sm:text-lg sm:leading-[1.68]">
                Gerencie horários, atendimentos, produtos e caixa pelo celular ou computador, com uma tela adaptada ao seu tipo de negócio.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-9 sm:gap-4">
                <button
                  type="button"
                  onClick={() => {
                    trackClickSignup(APP_ROUTES.home, 'hero');
                    navigate(APP_ROUTES.register);
                  }}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#F4F4F5] px-6 text-sm font-semibold text-[#101114] transition-colors hover:bg-[#E4E4E7] whitespace-nowrap cursor-pointer"
                >
                  <span>Criar conta</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <a
                  href="#como-funciona"
                  onClick={() => trackClickCta(APP_ROUTES.home, 'hero_how_it_works', '#como-funciona')}
                  className="pub-glass inline-flex h-12 items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium text-[#F4F4F5] transition-colors hover:border-[#B5BAC4] whitespace-nowrap"
                >
                  <span>Ver como funciona</span>
                  <ArrowDown className="h-4 w-4 text-[#B5BAC4]" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Celular em CSS 3D + 3 objetos de vidro decorativos flutuando */}
            <div className="relative flex items-center justify-center py-4 lg:col-span-5 lg:py-6">
              <HeroGlassObjects />
              <div className="relative z-10 w-full">
                <PhoneMockup3D screen="overview" flat={flatPhone} />
              </div>
            </div>
          </div>
        </section>

        {/* 3. FAIXA DOS 12 NEGÓCIOS */}
        <SegmentsMarquee onSelectSegment={handleChooseSegment} />

        {/* 4. COMO FUNCIONA (rolagem narrativa) */}
        <HowItWorksSection
          flatPhone={flatPhone}
          activeIndex={activeStoryStep}
          onSelectStep={setActiveStoryStep}
        />

        {/* 5. RECURSOS */}
        <FeaturesBentoSection />

        {/* 6. FATOS VERDADEIROS */}
        <TrueFactsSection />

        {/* 7. PLANOS */}
        <PricingSection sourcePath={APP_ROUTES.home} />

        {/* 8. PERGUNTAS FREQUENTES */}
        <FaqSection />

        {/* 9. CHAMADA FINAL */}
        <section className="relative overflow-hidden bg-[#0B0C0F]">
          <div className="pub-grid-backdrop pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="relative mx-auto max-w-[1000px] px-5 py-14 text-center sm:px-6 sm:py-20 lg:py-32">
            <h2 className="pub-reveal-line pub-title-gradient text-[clamp(2.1rem,5.4vw,4.25rem)] leading-[1.04] [text-wrap:balance]">
              Organize seu negócio sem perder <span className="pub-serif">tempo</span>.
            </h2>
            <p
              className="pub-reveal-line mx-auto mt-4 max-w-lg text-base leading-relaxed text-[#B5BAC4]"
              style={{ ['--reveal-delay' as string]: '80ms' }}
            >
              Crie sua conta, escolha o tipo do seu estabelecimento e comece a configurar o painel.
            </p>
            <div className="mt-7 flex justify-center sm:mt-9">
              <button
                type="button"
                onClick={() => {
                  trackClickSignup(APP_ROUTES.home, 'bottom_cta');
                  navigate(APP_ROUTES.register);
                }}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#F4F4F5] px-7 text-sm font-semibold text-[#101114] transition-colors hover:bg-[#E4E4E7] whitespace-nowrap cursor-pointer"
              >
                <span>Criar conta</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <MobileStickyCta label="Criar conta" to={APP_ROUTES.register} />
      {/* 10. RODAPÉ */}
      <PublicFooter />
    </div>
  );
}
