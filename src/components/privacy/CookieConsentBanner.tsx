import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Modal } from '@/src/components/ui';
import { useConsent } from '@/src/app/providers/ConsentProvider';
import { APP_ROUTES } from '@/src/types/routes';

interface ToggleRowProps {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (next: boolean) => void;
}

function ConsentToggleRow({ title, description, checked, disabled, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[#262A33] py-4 last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[#F4F4F5]">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-[#B5BAC4]">{description}</p>
      </div>
      <label className="relative inline-flex shrink-0 cursor-pointer items-center pt-0.5">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className={[
            'h-6 w-11 rounded-full border transition-colors',
            checked
              ? 'border-[#9DB38F] bg-[#9DB38F]'
              : 'border-[#363C49] bg-[#0B0C0F]',
            disabled ? 'opacity-60 cursor-not-allowed' : '',
          ].join(' ')}
        />
        <span
          className={[
            'pointer-events-none absolute left-1 top-[5px] h-4 w-4 rounded-full transition-transform',
            checked ? 'translate-x-5 bg-[#0B0C0F]' : 'translate-x-0 bg-[#B5BAC4]',
          ].join(' ')}
        />
        <span className="sr-only">{title}</span>
      </label>
    </div>
  );
}

export function CookieConsentBanner() {
  const {
    preferences,
    bannerOpen,
    modalOpen,
    openPreferencesModal,
    closePreferencesModal,
    acceptAll,
    rejectNonEssential,
    saveCustomPreferences,
  } = useConsent();

  const [functional, setFunctional] = useState<boolean>(preferences?.functional ?? false);
  const [analytics, setAnalytics] = useState<boolean>(preferences?.analytics ?? false);
  const [marketing, setMarketing] = useState<boolean>(preferences?.marketing ?? false);

  useEffect(() => {
    if (modalOpen) {
      setFunctional(preferences?.functional ?? false);
      setAnalytics(preferences?.analytics ?? false);
      setMarketing(preferences?.marketing ?? false);
    }
  }, [modalOpen, preferences]);

  // Reserva espaço no fim da página para o aviso não cobrir botões.
  const bannerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const banner = bannerRef.current;
    if (!bannerOpen || !banner) return;
    const apply = () => {
      document.body.style.paddingBottom = `${banner.offsetHeight}px`;
    };
    apply();
    window.addEventListener('resize', apply);
    return () => {
      window.removeEventListener('resize', apply);
      document.body.style.paddingBottom = '';
    };
  }, [bannerOpen]);

  return (
    <>
      {bannerOpen && (
        <aside
          ref={bannerRef}
          aria-label="Preferências de cookies"
          className="fixed inset-x-0 bottom-0 z-50 border-t border-[#262A33] bg-[#14161B] md:bg-[#14161B]/95 md:backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="mx-auto flex max-w-[1200px] flex-col gap-2.5 px-4 py-3 sm:px-6 sm:py-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
            <div className="max-w-2xl text-xs leading-snug text-[#B5BAC4]">
              <p className="line-clamp-3">
                Usamos armazenamento necessário para o site funcionar. Opcionais só ativam com sua
                escolha. Veja{' '}
                <Link
                  to={APP_ROUTES.cookies}
                  className="font-medium text-[#F4F4F5] underline underline-offset-2"
                >
                  Cookies
                </Link>{' '}
                e{' '}
                <Link
                  to={APP_ROUTES.privacy}
                  className="font-medium text-[#F4F4F5] underline underline-offset-2"
                >
                  Privacidade
                </Link>
                .
              </p>
            </div>

            <div className="flex flex-nowrap items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={rejectNonEssential}
                aria-label="Rejeitar cookies não necessários"
                className="min-h-[44px] h-11 px-3 text-xs sm:h-9 sm:min-h-0"
              >
                Rejeitar
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={openPreferencesModal}
                className="min-h-[44px] h-11 px-3 text-xs sm:h-9 sm:min-h-0"
              >
                Personalizar
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={acceptAll}
                className="min-h-[44px] h-11 flex-1 px-3.5 text-xs font-semibold sm:h-9 sm:min-h-0 sm:flex-none"
              >
                Aceitar todos
              </Button>
            </div>
          </div>
        </aside>
      )}

      <Modal
        open={modalOpen}
        onClose={closePreferencesModal}
        title="Preferências de cookies"
        description="Escolha quais categorias opcionais deseja autorizar. Você pode alterar ou revogar sua decisão a qualquer momento."
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={rejectNonEssential}>
              Rejeitar não necessários
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => saveCustomPreferences({ functional, analytics, marketing })}
            >
              Salvar preferências
            </Button>
          </>
        }
      >
        <div>
          <ConsentToggleRow
            title="Estritamente necessários"
            description="Essenciais para salvar sua escolha de consentimento e manter a sessão de autenticação quando configurada. Não podem ser desativados."
            checked={true}
            disabled={true}
          />
          <ConsentToggleRow
            title="Funcionais"
            description="Mantêm preferências opcionais de navegação, como o segmento selecionado durante a configuração inicial."
            checked={functional}
            onChange={setFunctional}
          />
          <ConsentToggleRow
            title="Analíticos"
            description="Autorizam medição de visitas e conversões nas páginas públicas via Google Analytics 4 (quando configurado), sem rastrear dashboards privados."
            checked={analytics}
            onChange={setAnalytics}
          />
          <ConsentToggleRow
            title="Publicitários"
            description="Nenhum rastreador publicitário está integrado atualmente. Esta opção permanece pronta para futuras integrações autorizadas."
            checked={marketing}
            onChange={setMarketing}
          />
        </div>
      </Modal>
    </>
  );
}
