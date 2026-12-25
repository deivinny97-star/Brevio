import { useState } from 'react';
import { PublicHeader } from '@/src/components/layout/PublicHeader';
import { PublicFooter } from '@/src/components/layout/PublicFooter';
import { PageMeta } from '@/src/components/seo/PageMeta';
import {
  Alert,
  Button,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  Input,
  Modal,
  SegmentedTabs,
  Select,
  Skeleton,
  Spinner,
  type TableColumn,
} from '@/src/components/ui';

interface TokenSwatch {
  name: string;
  hex: string;
  usage: string;
}

const PALETTE: TokenSwatch[] = [
  { name: 'Fundo principal', hex: '#101114', usage: 'Canvas global e áreas amplas' },
  { name: 'Superfícies', hex: '#191C22', usage: 'Cards, painéis e formulários' },
  { name: 'Bordas', hex: '#292E38', usage: 'Linhas divisórias discretas (1px)' },
  { name: 'Detalhes', hex: '#B5BAC4', usage: 'Textos secundários e ícones' },
  { name: 'Texto principal', hex: '#F4F4F5', usage: 'Títulos, botões primários e foco' },
];

interface EntitySpec {
  table: string;
  purpose: string;
  rls: string;
}

const ENTITY_SPECS: EntitySpec[] = [
  { table: 'profiles', purpose: 'Perfil vinculado ao auth.users', rls: 'Somente titular' },
  { table: 'businesses', purpose: 'Estabelecimentos do cliente', rls: 'Membros / Proprietário' },
  { table: 'business_members', purpose: 'Vínculo usuário ↔ papel', rls: 'Por business_id' },
  { table: 'segments', purpose: 'Catálogo dos 12 segmentos', rls: 'Leitura pública' },
  { table: 'plans', purpose: 'Estrutura comercial de planos', rls: 'Leitura pública' },
  { table: 'subscriptions', purpose: 'Assinaturas (futuro Mercado Pago)', rls: 'Escrita via backend' },
  { table: 'audit_logs', purpose: 'Trilha administrativa (LGPD)', rls: 'Owner / Manager' },
];

const specColumns: TableColumn<EntitySpec>[] = [
  {
    key: 'table',
    header: 'Entidade',
    render: (row) => <span className="font-mono text-xs text-[#F4F4F5]">{row.table}</span>,
  },
  {
    key: 'purpose',
    header: 'Finalidade',
    render: (row) => <span className="text-[#B5BAC4]">{row.purpose}</span>,
  },
  {
    key: 'rls',
    header: 'Política RLS',
    align: 'right',
    render: (row) => <span className="text-xs text-[#B5BAC4]">{row.rls}</span>,
  },
];

export function DesignSystemPage() {
  const [activeTab, setActiveTab] = useState<'componentes' | 'estados'>('componentes');
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-[#101114] text-[#F4F4F5]">
      <PageMeta
        title="Design System — BREVIO"
        description="Catálogo interno de tokens visuais, tipografia e componentes reutilizáveis da BREVIO."
        noindex={true}
        canonicalPath="/design-system"
      />
      <PublicHeader />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-16">
        <div className="flex flex-col gap-4 border-b border-[#292E38] pb-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[#8E95A2]">Fase 1 · Fundação</p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              Design System BREVIO
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#B5BAC4]">
              Tokens visuais, tipografia, componentes reutilizáveis e esquema inicial de entidades
              da plataforma.
            </p>
          </div>
          <SegmentedTabs
            items={[
              { value: 'componentes', label: 'Componentes' },
              { value: 'estados', label: 'Feedback e estados' },
            ]}
            value={activeTab}
            onChange={setActiveTab}
          />
        </div>

        {/* Palette */}
        <section className="mt-12">
          <h2 className="font-display text-lg font-semibold text-[#F4F4F5]">Paleta oficial</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PALETTE.map((swatch) => (
              <div
                key={swatch.hex}
                className="overflow-hidden rounded-lg border border-[#292E38] bg-[#191C22]"
              >
                <div
                  className="h-20 w-full border-b border-[#292E38]"
                  style={{ backgroundColor: swatch.hex }}
                />
                <div className="p-4">
                  <p className="text-sm font-medium text-[#F4F4F5]">{swatch.name}</p>
                  <p className="mt-1 font-mono text-xs tabular-nums text-[#B5BAC4]">{swatch.hex}</p>
                  <p className="mt-1.5 text-xs text-[#8E95A2]">{swatch.usage}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Typography */}
        <section className="mt-14">
          <h2 className="font-display text-lg font-semibold text-[#F4F4F5]">Tipografia</h2>
          <Card className="mt-5 grid gap-8 md:grid-cols-3">
            <div>
              <p className="text-xs text-[#8E95A2]">Display · Manrope</p>
              <p className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#F4F4F5]">
                Clareza operacional
              </p>
            </div>
            <div>
              <p className="text-xs text-[#8E95A2]">Interface · DM Sans</p>
              <p className="mt-2 text-sm leading-relaxed text-[#B5BAC4]">
                Textos objetivos, alto contraste e leitura confortável em telas desktop e móveis.
              </p>
            </div>
            <div>
              <p className="text-xs text-[#8E95A2]">Dados e código · JetBrains Mono</p>
              <p className="mt-2 font-mono text-lg tabular-nums text-[#F4F4F5]">R$ 1.490,00</p>
            </div>
          </Card>
        </section>

        {activeTab === 'componentes' ? (
          <section className="mt-14 grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Botões e ações"
                description="Estados consistentes com foco visível e resposta rápida."
              />
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button variant="primary">Primário</Button>
                <Button variant="secondary">Secundário</Button>
                <Button variant="ghost">Discreto</Button>
                <Button variant="danger">Excluir</Button>
                <Button loading>Processando</Button>
              </div>
              <div className="mt-6 border-t border-[#292E38] pt-5">
                <Button variant="secondary" onClick={() => setModalOpen(true)}>
                  Testar janela modal
                </Button>
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Campos de formulário"
                description="Rótulos claros, validação acessível e contraste elevado."
              />
              <div className="mt-6 flex flex-col gap-4">
                <Input label="Nome do estabelecimento" placeholder="Ex.: Studio Horizonte" />
                <Select
                  label="Papel do usuário"
                  options={[
                    { value: 'owner', label: 'Proprietário' },
                    { value: 'manager', label: 'Gerente' },
                    { value: 'staff', label: 'Funcionário' },
                  ]}
                />
                <Input
                  label="Exemplo de validação"
                  defaultValue="contato@"
                  error="Informe um endereço de e-mail válido."
                />
              </div>
            </Card>
          </section>
        ) : (
          <section className="mt-14 grid gap-6 lg:grid-cols-2">
            <Card className="flex flex-col gap-4">
              <CardHeader title="Alertas e mensagens" />
              <Alert tone="info" title="Informação">
                Alterações administrativas são registradas para auditoria.
              </Alert>
              <Alert tone="success" title="Sucesso">
                Configuração validada com segurança.
              </Alert>
              <Alert tone="warning" title="Atenção">
                Integração externa aguardando configuração de variáveis de ambiente.
              </Alert>
              <Alert tone="danger" title="Erro">
                Não foi possível validar suas credenciais. Tente novamente.
              </Alert>
            </Card>

            <Card className="flex flex-col gap-6">
              <CardHeader title="Carregamento e estado vazio" />
              <div className="space-y-3">
                <Spinner label="Sincronizando dados..." />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
              <EmptyState
                title="Nenhum registro encontrado"
                description="Assim que o módulo operacional for habilitado, os registros aparecerão aqui."
              />
            </Card>
          </section>
        )}

        {/* Database Architecture Reference Table */}
        <section className="mt-14">
          <h2 className="mb-5 font-display text-lg font-semibold text-[#F4F4F5]">
            Resumo das entidades da Fase 1 (PostgreSQL)
          </h2>
          <DataTable
            columns={specColumns}
            rows={ENTITY_SPECS}
            rowKey={(row) => row.table}
          />
        </section>
      </main>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Janela modal reutilizável"
        description="Fecha com ESC ou clicando fora da área principal."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => setModalOpen(false)}>Confirmar</Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-[#B5BAC4]">
          Este componente será utilizado em cadastros rápidos, confirmações e detalhes de registros
          a partir da Fase 4.
        </p>
      </Modal>

      <PublicFooter />
    </div>
  );
}
