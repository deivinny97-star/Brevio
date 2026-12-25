export const APP_ROUTES = {
  home: '/',
  designSystem: '/design-system',
  plans: '/planos',
  privacy: '/privacidade',
  cookies: '/cookies',
  contact: '/contato',
  confirmation: '/confirmacao',
  login: '/entrar',
  register: '/criar-conta',
  forgotPassword: '/recuperar-senha',
  resetPassword: '/redefinir-senha',
  onboardingSegment: '/configuracao/segmento',
  onboardingBusiness: '/configuracao/estabelecimento',
  dashboard: '/painel',
  businesses: '/painel/estabelecimentos',
  customers: '/painel/clientes',
  services: '/painel/servicos',
  products: '/painel/produtos',
  categories: '/painel/categorias',
  inventory: '/painel/estoque',
  appointments: '/painel/agenda',
  sales: '/painel/vendas',
  workOrders: '/painel/ordens',
  foodOrders: '/painel/pedidos',
  reports: '/painel/relatorios',
  activity: '/painel/atividades',
  team: '/painel/equipe',
  settings: '/configuracoes',
} as const;

export function getCustomerDetailPath(customerId: string): string {
  return `${APP_ROUTES.customers}/${encodeURIComponent(customerId)}`;
}

export type AppRoutePath = (typeof APP_ROUTES)[keyof typeof APP_ROUTES];

export type RouteCategory = 'public_trackable' | 'auth' | 'private' | 'internal';

export const PUBLIC_INDEXABLE_ROUTES: readonly string[] = [
  APP_ROUTES.home,
  APP_ROUTES.plans,
  APP_ROUTES.privacy,
  APP_ROUTES.cookies,
  APP_ROUTES.contact,
];

/**
 * Classificação centralizada das rotas da BREVIO.
 * Apenas rotas explicitamente marcadas como `public_trackable` podem emitir eventos ao GA4.
 * Qualquer rota não listada (ex.: 404 ou futuras rotas privadas) é negada por padrão.
 */
export const ROUTE_CLASSIFICATION: Record<AppRoutePath, { category: RouteCategory; publicTitle?: string }> = {
  [APP_ROUTES.home]: {
    category: 'public_trackable',
    publicTitle: 'BREVIO — Gestão Empresarial Multissegmento',
  },
  [APP_ROUTES.plans]: {
    category: 'public_trackable',
    publicTitle: 'Planos e Estrutura Comercial — BREVIO',
  },
  [APP_ROUTES.privacy]: {
    category: 'public_trackable',
    publicTitle: 'Política de Privacidade — BREVIO',
  },
  [APP_ROUTES.cookies]: {
    category: 'public_trackable',
    publicTitle: 'Política de Cookies — BREVIO',
  },
  [APP_ROUTES.contact]: {
    category: 'public_trackable',
    publicTitle: 'Contato e Suporte — BREVIO',
  },
  [APP_ROUTES.confirmation]: { category: 'internal' },
  [APP_ROUTES.designSystem]: { category: 'internal' },
  [APP_ROUTES.login]: { category: 'auth' },
  [APP_ROUTES.register]: { category: 'auth' },
  [APP_ROUTES.forgotPassword]: { category: 'auth' },
  [APP_ROUTES.resetPassword]: { category: 'auth' },
  [APP_ROUTES.onboardingSegment]: { category: 'private' },
  [APP_ROUTES.onboardingBusiness]: { category: 'private' },
  [APP_ROUTES.dashboard]: { category: 'private' },
  [APP_ROUTES.businesses]: { category: 'private' },
  [APP_ROUTES.customers]: { category: 'private' },
  [APP_ROUTES.services]: { category: 'private' },
  [APP_ROUTES.products]: { category: 'private' },
  [APP_ROUTES.categories]: { category: 'private' },
  [APP_ROUTES.inventory]: { category: 'private' },
  [APP_ROUTES.appointments]: { category: 'private' },
  [APP_ROUTES.sales]: { category: 'private' },
  [APP_ROUTES.workOrders]: { category: 'private' },
  [APP_ROUTES.foodOrders]: { category: 'private' },
  [APP_ROUTES.reports]: { category: 'private' },
  [APP_ROUTES.activity]: { category: 'private' },
  [APP_ROUTES.team]: { category: 'private' },
  [APP_ROUTES.settings]: { category: 'private' },
};

const PRIVATE_PREFIXES = ['/painel', '/configuracoes', '/configuracao'];

/**
 * Remove query string, fragmento hash e barra final redundante.
 */
export function normalizePathname(rawPath: string): string {
  const withoutHashOrQuery = rawPath.split('#')[0].split('?')[0].trim();
  if (!withoutHashOrQuery || !withoutHashOrQuery.startsWith('/')) {
    return '/';
  }
  const normalized = withoutHashOrQuery.replace(/\/+$/, '');
  return normalized || '/';
}

/**
 * Retorna true somente para rotas públicas explicitamente autorizadas para analytics.
 * Nega por padrão todas as rotas privadas, de autenticação, internas ou desconhecidas.
 */
export function isTrackablePublicRoute(rawPath: string): boolean {
  const pathname = normalizePathname(rawPath);
  const entry = ROUTE_CLASSIFICATION[pathname as AppRoutePath];
  return entry?.category === 'public_trackable';
}

export function isPrivateRoute(rawPath: string): boolean {
  const pathname = normalizePathname(rawPath);
  if (PRIVATE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return true;
  }
  const entry = ROUTE_CLASSIFICATION[pathname as AppRoutePath];
  return entry?.category === 'private';
}

export function getPublicRouteTitle(rawPath: string): string | null {
  const pathname = normalizePathname(rawPath);
  const entry = ROUTE_CLASSIFICATION[pathname as AppRoutePath];
  if (entry?.category !== 'public_trackable') {
    return null;
  }
  return entry.publicTitle ?? null;
}
