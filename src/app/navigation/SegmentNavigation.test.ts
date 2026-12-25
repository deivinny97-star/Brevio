import { describe, expect, it } from 'vitest';
import { SEGMENT_REGISTRY } from '@/src/segments/registry';
import { getBusinessPermissions } from '@/src/lib/permissions';
import {
  buildSidebarNavigation,
  LEGACY_ROUTE_REDIRECTS,
  resolveActiveNavTarget,
} from './segmentNavigation';
import { APP_ROUTES, normalizePathname, ROUTE_CLASSIFICATION, type AppRoutePath } from '@/src/types/routes';

const BROKEN_LEGACY_PATHS = new Set([
  '/painel/sessoes',
  '/painel/fila',
  '/painel/mesas',
  '/painel/caixa',
  '/painel/financeiro',
]);

describe('Navegação unificada dos 12 segmentos (Etapa H2)', () => {
  it('contém exatamente os 12 segmentos oficiais da BREVIO', () => {
    expect(SEGMENT_REGISTRY).toHaveLength(12);
    const slugs = new Set(SEGMENT_REGISTRY.map((s) => s.slug));
    expect(slugs.size).toBe(12);
  });

  it('nenhum manifesto declara caminhos quebrados e todos apontam para rotas reais registradas', () => {
    for (const segment of SEGMENT_REGISTRY) {
      expect(segment.navigation.length).toBeGreaterThanOrEqual(4);
      for (const item of segment.navigation) {
        const basePath = normalizePathname(item.path);
        expect(BROKEN_LEGACY_PATHS.has(basePath), `${segment.slug} usa caminho quebrado: ${basePath}`).toBe(false);
        expect(
          ROUTE_CLASSIFICATION[basePath as AppRoutePath],
          `${segment.slug} aponta para rota não registrada: ${basePath}`
        ).toBeDefined();
      }
    }
  });

  it('gera navegação lateral sem duplicatas para owner, manager e staff em todos os 12 segmentos', () => {
    for (const role of ['owner', 'manager', 'staff'] as const) {
      const permissions = getBusinessPermissions(role);
      for (const segment of SEGMENT_REGISTRY) {
        const nav = buildSidebarNavigation(segment, permissions);
        const targets = nav.map((n) => n.to);
        expect(new Set(targets).size, `duplicata em ${segment.slug} (${role})`).toBe(targets.length);

        for (const entry of nav) {
          const base = normalizePathname(entry.to);
          expect(ROUTE_CLASSIFICATION[base as AppRoutePath]).toBeDefined();
        }

        if (role === 'staff') {
          expect(targets, `staff não deve ver relatórios em ${segment.slug}`).not.toContain(APP_ROUTES.reports);
          expect(targets, `staff não deve ver atividades em ${segment.slug}`).not.toContain(APP_ROUTES.activity);
        } else {
          expect(targets, `${role} deve ver relatórios em ${segment.slug}`).toContain(APP_ROUTES.reports);
          expect(targets, `${role} deve ver atividades em ${segment.slug}`).toContain(APP_ROUTES.activity);
        }
      }
    }
  });

  it('destaca exatamente um item quando há deep links com ?tab= na mesma rota base', () => {
    const restaurant = SEGMENT_REGISTRY.find((s) => s.slug === 'restaurant')!;
    const nav = buildSidebarNavigation(restaurant, getBusinessPermissions('owner'));

    expect(resolveActiveNavTarget(nav, '/painel/pedidos', '?tab=tables')).toBe('/painel/pedidos?tab=tables');
    expect(resolveActiveNavTarget(nav, '/painel/pedidos', '')).toBe('/painel/pedidos');
    expect(resolveActiveNavTarget(nav, '/painel/clientes/123e4567-e89b-12d3-a456-426614174000', '')).toBe(
      '/painel/clientes'
    );
  });

  it('redirecionamentos legados resolvem exclusivamente para rotas reais existentes', () => {
    for (const redirect of LEGACY_ROUTE_REDIRECTS) {
      const targetBase = normalizePathname(redirect.to);
      expect(ROUTE_CLASSIFICATION[targetBase as AppRoutePath]).toBeDefined();
    }
  });

  it('clínica de estética mantém escopo estritamente administrativo (sem promessa de prontuário clínico)', () => {
    const aesthetics = SEGMENT_REGISTRY.find((s) => s.slug === 'aesthetics-clinic')!;
    const allText = `${aesthetics.description} ${aesthetics.navigation.map((n) => n.label).join(' ')}`.toLowerCase();
    expect(allText).not.toContain('pacientes');
    expect(allText).not.toContain('prontuário');
    expect(allText).not.toContain('fichas de atendimento');
  });
});
