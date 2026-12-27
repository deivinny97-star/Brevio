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
import {
  buildSidebarNavigation,
  resolveActiveNavTarget,
  type SidebarIconKey,
} from '@/src/app/navigation/segmentNavigation';
import { useAuth } from '@/src/hooks/useAuth';
import { useActiveBusiness } from '@/src/hooks/useActiveBusiness';
import { Alert } from '@/src/components/ui';
import { BusinessSwitcher } from './BusinessSwitcher';
import { cn } from '@/src/lib/cn';

const SIDEBAR_ICONS: Record<SidebarIconKey, typeof LayoutGrid> = {
  dashboard: LayoutGrid,
  appointments: CalendarDays,
  sales: ShoppingCart,
  workOrders: Wrench,
  foodOrders: Utensils,
  customers: Contact2,
  services: Briefcase,
  products: Package,
  categories: Tags,
  inventory: Boxes,
  reports: BarChart3,
  activity: History,
  businesses: Building2,
  team: Users,
  plans: CreditCard,
  settings: Settings,
};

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

  const navItems = buildSidebarNavigation(activeSegment, permissions);
  const activeNavTarget = resolveActiveNavTarget(navItems, location.pathname, location.search);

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
    <div className="flex h-full flex-col bg-[#0B0C0F] border-r border-[#262A33]">
      <div className="flex h-16 items-center justify-between px-5 sm:px-6 border-b border-[#262A33]">
        <Link
          to={APP_ROUTES.home}
          className="font-display text-base font-semibold tracking-[0.06em] text-[#F4F4F5] whitespace-nowrap"
        >
          BREVIO
        </Link>
        <button
          type="button"
          className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[#B5BAC4] hover:bg-[#14161B] hover:text-[#F4F4F5] cursor-pointer"
          aria-label="Fechar navegação"
          onClick={() => setSidebarOpen(false)}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-5 sm:py-6">
        <BusinessSwitcher onNavigate={() => setSidebarOpen(false)} />

        <nav aria-label="Menu do sistema" className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = SIDEBAR_ICONS[item.icon];
            const active = activeNavTarget === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  'flex min-h-[44px] h-11 lg:min-h-[40px] lg:h-10 items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors whitespace-nowrap',
                  active
                    ? 'bg-[#191C22] text-[#F4F4F5] border border-[#262A33]'
                    : 'text-[#B5BAC4] hover:bg-[#14161B] hover:text-[#F4F4F5] border border-transparent'
                )}
              >
                <Icon
                  className={cn('h-4 w-4 shrink-0', active ? 'text-[#9DB38F]' : 'text-[#B5BAC4]')}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {activeSegment && (
          <div className="mt-7 border-t border-[#262A33] pt-5">
            <p className="px-2 text-xs text-[#9BA2B0]">
              Segmento ativo · {activeSegment.name}
            </p>
          </div>
        )}
      </div>

      <div className="border-t border-[#262A33] p-4">
        {user ? (
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#F4F4F5]">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-busy={signingOut}
              className="inline-flex h-11 w-11 lg:h-9 lg:w-9 items-center justify-center rounded-[10px] text-[#B5BAC4] hover:bg-[#191C22] hover:text-[#F4F4F5] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
              aria-label="Sair da conta"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <Link
            to={APP_ROUTES.login}
            className="flex min-h-[44px] h-11 w-full items-center justify-center rounded-[10px] border border-[#262A33] bg-[#14161B] text-xs font-medium text-[#F4F4F5] hover:bg-[#191C22] transition-colors"
          >
            Entrar na conta
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#0B0C0F] text-[#F4F4F5] overflow-x-clip">
      <aside className="hidden lg:block lg:w-64 lg:shrink-0">{sidebarContent}</aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/80"
          onClick={() => setSidebarOpen(false)}
        >
          <aside className="w-72 max-w-[85vw] h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-[64px] items-center justify-between gap-3 border-b border-[#262A33] bg-[#0B0C0F] px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#262A33] bg-[#14161B] text-[#F4F4F5] hover:bg-[#191C22] cursor-pointer shrink-0"
              aria-label="Abrir navegação"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs text-[#9BA2B0]">{breadcrumb}</p>
              <h1 className="truncate text-base font-semibold text-[#F4F4F5] tracking-tight">{title}</h1>
            </div>
          </div>

          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </header>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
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
