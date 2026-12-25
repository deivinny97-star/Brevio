import type { BusinessPermissions } from '@/src/lib/permissions';
import type { SegmentDefinition, SegmentNavItem, SegmentNavPermission } from '@/src/types/domain';
import { APP_ROUTES, normalizePathname } from '@/src/types/routes';

export type SidebarIconKey =
  | 'dashboard'
  | 'appointments'
  | 'sales'
  | 'workOrders'
  | 'foodOrders'
  | 'customers'
  | 'services'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'reports'
  | 'activity'
  | 'businesses'
  | 'team'
  | 'plans'
  | 'settings';

export interface SidebarNavEntry {
  id: string;
  label: string;
  to: string;
  icon: SidebarIconKey;
  source: 'segment' | 'shared';
  requiredPermission?: SegmentNavPermission;
}

/**
 * Redirecionamentos compatíveis para caminhos legados que existiam nos manifests
 * antes da unificação de navegação da Etapa H2.
 * Todas as rotas continuam protegidas por <ProtectedRoute>.
 */
export const LEGACY_ROUTE_REDIRECTS = [
  { from: '/painel/sessoes', to: APP_ROUTES.appointments },
  { from: '/painel/fila', to: APP_ROUTES.appointments },
  { from: '/painel/mesas', to: `${APP_ROUTES.foodOrders}?tab=tables` },
  { from: '/painel/caixa', to: APP_ROUTES.sales },
  { from: '/painel/financeiro', to: APP_ROUTES.reports },
] as const;

const SHARED_MODULE_ENTRIES: readonly SidebarNavEntry[] = [
  { id: 'overview', label: 'Painel', to: APP_ROUTES.dashboard, icon: 'dashboard', source: 'shared' },
  { id: 'customers', label: 'Clientes', to: APP_ROUTES.customers, icon: 'customers', source: 'shared' },
  { id: 'services', label: 'Serviços', to: APP_ROUTES.services, icon: 'services', source: 'shared' },
  { id: 'products', label: 'Produtos', to: APP_ROUTES.products, icon: 'products', source: 'shared' },
  { id: 'categories', label: 'Categorias', to: APP_ROUTES.categories, icon: 'categories', source: 'shared' },
  { id: 'inventory', label: 'Estoque', to: APP_ROUTES.inventory, icon: 'inventory', source: 'shared' },
  {
    id: 'reports',
    label: 'Relatórios',
    to: APP_ROUTES.reports,
    icon: 'reports',
    source: 'shared',
    requiredPermission: 'canViewReports',
  },
  {
    id: 'activity',
    label: 'Atividades',
    to: APP_ROUTES.activity,
    icon: 'activity',
    source: 'shared',
    requiredPermission: 'canViewAuditLogs',
  },
  { id: 'businesses', label: 'Estabelecimentos', to: APP_ROUTES.businesses, icon: 'businesses', source: 'shared' },
  { id: 'team', label: 'Equipe', to: APP_ROUTES.team, icon: 'team', source: 'shared' },
  { id: 'plans', label: 'Planos', to: APP_ROUTES.plans, icon: 'plans', source: 'shared' },
  { id: 'settings', label: 'Configurações', to: APP_ROUTES.settings, icon: 'settings', source: 'shared' },
];

function resolveIconForPath(path: string): SidebarIconKey {
  const base = normalizePathname(path);
  switch (base) {
    case APP_ROUTES.dashboard:
      return 'dashboard';
    case APP_ROUTES.appointments:
      return 'appointments';
    case APP_ROUTES.sales:
      return 'sales';
    case APP_ROUTES.workOrders:
      return 'workOrders';
    case APP_ROUTES.foodOrders:
      return 'foodOrders';
    case APP_ROUTES.customers:
      return 'customers';
    case APP_ROUTES.services:
      return 'services';
    case APP_ROUTES.products:
      return 'products';
    case APP_ROUTES.categories:
      return 'categories';
    case APP_ROUTES.inventory:
      return 'inventory';
    case APP_ROUTES.reports:
      return 'reports';
    case APP_ROUTES.activity:
      return 'activity';
    case APP_ROUTES.businesses:
      return 'businesses';
    case APP_ROUTES.team:
      return 'team';
    case APP_ROUTES.plans:
      return 'plans';
    case APP_ROUTES.settings:
      return 'settings';
    default:
      return 'dashboard';
  }
}

function isAllowedByPermission(
  requiredPermission: SegmentNavPermission | undefined,
  permissions: Pick<BusinessPermissions, 'canViewReports' | 'canViewAuditLogs'>
): boolean {
  if (!requiredPermission) return true;
  return Boolean(permissions[requiredPermission]);
}

function toNavEntry(item: SegmentNavItem): SidebarNavEntry {
  return {
    id: item.id,
    label: item.label,
    to: item.path,
    icon: resolveIconForPath(item.path),
    source: 'segment',
    requiredPermission: item.requiredPermission,
  };
}

/**
 * Fonte única de verdade para navegação lateral da BREVIO.
 * Combina os itens reais do manifesto do segmento ativo com os módulos
 * compartilhados da plataforma, sem duplicar caminhos e respeitando o papel.
 */
export function buildSidebarNavigation(
  segment: SegmentDefinition | null | undefined,
  permissions: Pick<BusinessPermissions, 'canViewReports' | 'canViewAuditLogs'>
): SidebarNavEntry[] {
  const result: SidebarNavEntry[] = [];
  const seenBasePaths = new Set<string>();
  const seenExactTargets = new Set<string>();

  const pushEntry = (entry: SidebarNavEntry) => {
    if (!isAllowedByPermission(entry.requiredPermission, permissions)) return;
    if (seenExactTargets.has(entry.to)) return;
    seenExactTargets.add(entry.to);
    seenBasePaths.add(normalizePathname(entry.to));
    result.push(entry);
  };

  if (segment?.navigation?.length) {
    for (const item of segment.navigation) {
      pushEntry(toNavEntry(item));
    }
  } else {
    pushEntry(SHARED_MODULE_ENTRIES[0]);
    pushEntry({
      id: 'schedule',
      label: 'Agenda',
      to: APP_ROUTES.appointments,
      icon: 'appointments',
      source: 'shared',
    });
  }

  for (const shared of SHARED_MODULE_ENTRIES) {
    const base = normalizePathname(shared.to);
    if (seenBasePaths.has(base)) continue;
    pushEntry(shared);
  }

  return result;
}

/**
 * Resolve o único item de navegação ativo priorizando correspondência exata
 * com query string (?tab=...) antes da rota base.
 */
export function resolveActiveNavTarget(
  entries: readonly SidebarNavEntry[],
  currentPathname: string,
  currentSearch: string
): string | null {
  const currentBase = normalizePathname(currentPathname);
  const currentParams = new URLSearchParams(currentSearch);

  // 1. Prioridade: correspondência exata de rota + parâmetros (?tab=...)
  for (const entry of entries) {
    const [rawBase, rawQuery] = entry.to.split('?');
    if (!rawQuery) continue;
    if (normalizePathname(rawBase) !== currentBase) continue;
    const expectedParams = new URLSearchParams(rawQuery);
    let allMatch = true;
    for (const [key, value] of expectedParams.entries()) {
      if (currentParams.get(key) !== value) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return entry.to;
  }

  // 2. Correspondência de rota base (incluindo /painel/clientes/:id)
  for (const entry of entries) {
    const [rawBase, rawQuery] = entry.to.split('?');
    if (rawQuery) continue;
    const itemBase = normalizePathname(rawBase);
    if (itemBase === APP_ROUTES.customers) {
      if (currentBase === itemBase || currentBase.startsWith(`${itemBase}/`)) {
        return entry.to;
      }
    }
    if (currentBase === itemBase) {
      return entry.to;
    }
  }

  return null;
}
