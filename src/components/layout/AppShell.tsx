import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  Briefcase,
  Building2,
  CalendarDays,
  Contact2,
  CreditCard,
  History,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingCart,
  Tags,
  Users,
  Utensils,
  Wrench,
  X,
} from 'lucide-react';
import { APP_ROUTES } from '@/src/types/routes';
import { getSegmentBySlug } from '@/src/segments/registry';
import { getSegmentOperationalModule } from '@/src/lib/operationsValidation';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { Alert } from '@/src/components/ui';
import { BusinessSwitcher } from './BusinessSwitcher';
import { cn } from '@/src/lib/cn';

export function AppShell({
  title,
  breadcrumb,
  children,
  headerAction,
}: {
  title: string;
  breadcrumb: string;
  children: ReactNode;
  headerAction?: ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, selectedSegmentSlug, signOut } = useAuth();
  const { activeSegment: businessSegment, permissions } = useActiveBusiness();
  const activeSegment = businessSegment ?? getSegmentBySlug(selectedSegmentSlug) ?? null;

  const primaryModule = getSegmentOperationalModule(activeSegment?.slug);

  const primaryOperationalNav =
    primaryModule === 'sales'
      ? { label: 'Vendas e PDV', to: APP_ROUTES.sales, icon: ShoppingCart }
      : primaryModule === 'workOrders'
        ? { label: 'Ordens de serviço', to: APP_ROUTES.workOrders, icon: Wrench }
        : primaryModule === 'foodOrders'
          ? { label: 'Pedidos e cozinha', to: APP_ROUTES.foodOrders, icon: Utensils }
          : {
              label: activeSegment?.slug === 'car-wash' ? 'Fila e agenda' : 'Agenda',
              to: APP_ROUTES.appointments,
              icon: CalendarDays,
            };

  const navItems = [
    { label: 'Painel', to: APP_ROUTES.dashboard, icon: LayoutGrid },
    primaryOperationalNav,
    { label: 'Clientes', to: APP_ROUTES.customers, icon: Contact2 },
    { label: 'Serviços', to: APP_ROUTES.services, icon: Briefcase },
    { label: 'Produtos', to: APP_ROUTES.products, icon: Package },
    { label: 'Categorias', to: APP_ROUTES.categories, icon: Tags },
    { label: 'Estoque', to: APP_ROUTES.inventory, icon: Boxes },
    ...(permissions.canViewReports
      ? [{ label: 'Relatórios', to: APP_ROUTES.reports, icon: BarChart3 }]
      : []),
    ...(permissions.canViewAuditLogs
      ? [{ label: 'Atividades', to: APP_ROUTES.activity, icon: History }]
      : []),
    { label: 'Estabelecimentos', to: APP_ROUTES.businesses, icon: Building2 },
    { label: 'Equipe', to: APP_ROUTES.team, icon: Users },
    { label: 'Planos', to: APP_ROUTES.plans, icon: CreditCard },
    { label: 'Configurações', to: APP_ROUTES.settings, icon: Settings },
  ];

  const handleSignOut = async () => {
    if (signingOut) return;
    setSignOutError(null);
    setSigningOut(true);
    const result = await signOut();
    setSigningOut(false);

    if (!result.ok) {
      setSignOutError(result.error ?? 'Não foi possível encerrar a sessão agora.');
      return;
    }

    navigate(APP_ROUTES.home, { replace: true });
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#101114] border-r border-[#292E38]">
      <div className="flex h-16 items-center justify-between px-6 border-b border-[#292E38]">
        <Link
          to={APP_ROUTES.home}
          className="font-display text-base font-bold tracking-[0.06em] text-[#F4F4F5] whitespace-nowrap"
        >
          BREVIO
        </Link>
        <button
          type="button"
          className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-md text-[#B5BAC4] hover:text-[#F4F4F5] cursor-pointer"
          aria-label="Fechar navegação"
          onClick={() => setSidebarOpen(false)}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-6">
        <BusinessSwitcher onNavigate={() => setSidebarOpen(false)} />

        <nav aria-label="Menu do sistema" className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.to === APP_ROUTES.customers
                ? location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)
                : location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  'flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors whitespace-nowrap',
                  active
                    ? 'bg-[#191C22] text-[#F4F4F5] border border-[#292E38]'
                    : 'text-[#B5BAC4] hover:bg-[#191C22]/60 hover:text-[#F4F4F5] border border-transparent'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {activeSegment && (
          <div className="mt-8 border-t border-[#292E38] pt-6">
            <p className="px-2 text-xs text-[#8E95A2]">
              Segmento ativo · {activeSegment.name}
            </p>
          </div>
        )}
      </div>

      <div className="border-t border-[#292E38] p-4">
        {user ? (
          <div className="flex items-center justify-between gap-2 px-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#F4F4F5]">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-busy={signingOut}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md text-[#B5BAC4] hover:bg-[#191C22] hover:text-[#F4F4F5] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              aria-label="Sair da conta"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Link
            to={APP_ROUTES.login}
            className="flex h-10 w-full items-center justify-center rounded-md border border-[#292E38] bg-[#191C22] text-xs font-medium text-[#F4F4F5] hover:bg-[#20242C] transition-colors"
          >
            Entrar na conta
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#101114] text-[#F4F4F5]">
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{sidebarContent}</aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/70"
          onClick={() => setSidebarOpen(false)}
        >
          <aside className="w-72 max-w-[85vw] h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-[#292E38] bg-[#101114] px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#292E38] bg-[#191C22] text-[#F4F4F5] cursor-pointer shrink-0"
              aria-label="Abrir navegação"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs text-[#8E95A2]">{breadcrumb}</p>
              <h1 className="truncate text-base font-semibold text-[#F4F4F5]">{title}</h1>
            </div>
          </div>

          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </header>

        <main className="flex-1 p-6 lg:p-8">
          {signOutError && (
            <Alert tone="danger" className="mb-6">
              {signOutError}
            </Alert>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
