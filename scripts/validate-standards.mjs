import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const failures = [];
let checksPassed = 0;

function pass(msg) {
  checksPassed += 1;
  console.log(`PASS  ${msg}`);
}

function fail(msg) {
  failures.push(msg);
  console.error(`FAIL  ${msg}`);
}

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function exists(relPath) {
  return fs.existsSync(path.join(ROOT, relPath));
}

function walkFiles(dir, exts) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

// 1. Governance docs
for (const doc of [
  'PROJECT_RULES.md',
  'SECURITY_PRIVACY_STANDARD.md',
  'SEO_UX_STANDARD.md',
  'CHANGE_CHECKLIST.md',
]) {
  if (exists(doc) && read(doc).trim().length > 200) {
    pass(`Documento permanente presente: ${doc}`);
  } else {
    fail(`Documento permanente ausente ou incompleto: ${doc}`);
  }
}

// 2. robots.txt
if (!exists('public/robots.txt')) {
  fail('Arquivo public/robots.txt não encontrado.');
} else {
  const robots = read('public/robots.txt');
  const requiredDisallows = [
    '/entrar',
    '/criar-conta',
    '/recuperar-senha',
    '/redefinir-senha',
    '/configuracao/',
    '/painel',
    '/configuracoes',
    '/confirmacao',
    '/design-system',
  ];
  const missing = requiredDisallows.filter((p) => !robots.includes(`Disallow: ${p}`));
  if (missing.length === 0) {
    pass('public/robots.txt restringe todas as rotas privadas esperadas.');
  } else {
    fail(`public/robots.txt não restringe: ${missing.join(', ')}`);
  }
}

// 3. index.html metadata + JSON-LD validity
const indexHtml = read('index.html');
for (const token of [
  '<title>',
  'name="description"',
  'property="og:title"',
  'property="og:description"',
  'property="og:image"',
  'name="twitter:card"',
  'application/ld+json',
]) {
  if (indexHtml.includes(token)) {
    pass(`index.html contém ${token}`);
  } else {
    fail(`index.html está sem ${token}`);
  }
}

const jsonLdMatches = [...indexHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
if (jsonLdMatches.length === 0) {
  fail('Nenhum bloco JSON-LD encontrado em index.html.');
} else {
  for (const match of jsonLdMatches) {
    try {
      JSON.parse(match[1]);
      pass('Bloco JSON-LD em index.html possui sintaxe JSON válida.');
    } catch {
      fail('Bloco JSON-LD em index.html contém JSON inválido.');
    }
  }
}

// 4. PageMeta uniqueness and noindex rules
const pages = [
  { file: 'src/modules/landing/HomePage.tsx', noindex: false },
  { file: 'src/modules/subscriptions/PlansPage.tsx', noindex: false },
  { file: 'src/modules/legal/PrivacyPolicyPage.tsx', noindex: false },
  { file: 'src/modules/legal/CookiesPolicyPage.tsx', noindex: false },
  { file: 'src/modules/legal/ContactPage.tsx', noindex: false },
  { file: 'src/modules/legal/ConfirmationPage.tsx', noindex: true },
  { file: 'src/modules/auth/LoginPage.tsx', noindex: true },
  { file: 'src/modules/auth/RegisterPage.tsx', noindex: true },
  { file: 'src/modules/auth/ForgotPasswordPage.tsx', noindex: true },
  { file: 'src/modules/auth/ResetPasswordPage.tsx', noindex: true },
  { file: 'src/modules/businesses/SegmentSelectionPage.tsx', noindex: true },
  { file: 'src/modules/businesses/BusinessSetupPage.tsx', noindex: true },
  { file: 'src/modules/dashboard/DashboardPage.tsx', noindex: true },
  { file: 'src/modules/businesses/BusinessesPage.tsx', noindex: true },
  { file: 'src/modules/customers/CustomersPage.tsx', noindex: true },
  { file: 'src/modules/customers/CustomerDetailPage.tsx', noindex: true },
  { file: 'src/modules/catalog/ServicesPage.tsx', noindex: true },
  { file: 'src/modules/catalog/ProductsPage.tsx', noindex: true },
  { file: 'src/modules/catalog/CategoriesPage.tsx', noindex: true },
  { file: 'src/modules/inventory/InventoryPage.tsx', noindex: true },
  { file: 'src/modules/operations/AppointmentsPage.tsx', noindex: true },
  { file: 'src/modules/operations/SalesPage.tsx', noindex: true },
  { file: 'src/modules/operations/WorkOrdersPage.tsx', noindex: true },
  { file: 'src/modules/operations/FoodOrdersPage.tsx', noindex: true },
  { file: 'src/modules/businesses/BusinessMembersPage.tsx', noindex: true },
  { file: 'src/modules/reports/ReportsPage.tsx', noindex: true },
  { file: 'src/modules/reports/ActivityLogPage.tsx', noindex: true },
  { file: 'src/modules/settings/SettingsPage.tsx', noindex: true },
  { file: 'src/modules/design-system/DesignSystemPage.tsx', noindex: true },
  { file: 'src/app/routes/NotFoundPage.tsx', noindex: true },
];

const seenTitles = new Map();
for (const page of pages) {
  if (!exists(page.file)) {
    fail(`Página esperada ausente: ${page.file}`);
    continue;
  }
  const content = read(page.file);
  if (!content.includes('<PageMeta')) {
    fail(`Página sem componente <PageMeta>: ${page.file}`);
    continue;
  }
  const titleMatch = content.match(/<PageMeta[\s\S]*?title="([^"]+)"/);
  if (!titleMatch) {
    fail(`Não foi possível detectar title estático em <PageMeta>: ${page.file}`);
  } else {
    const title = titleMatch[1];
    if (seenTitles.has(title)) {
      fail(`Título duplicado "${title}" em ${page.file} e ${seenTitles.get(title)}`);
    } else {
      seenTitles.set(title, page.file);
    }
  }
  if (page.noindex && !content.includes('noindex={true}')) {
    fail(`Rota privada/confirmação/404 sem noindex={true}: ${page.file}`);
  }
}
if (seenTitles.size === pages.length) {
  pass(`Todas as ${pages.length} rotas possuem <PageMeta> com títulos únicos.`);
}

// 5. Security & accessibility static scan of src/
const initialFailureCount = failures.length;
const srcFiles = walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx']);
for (const filePath of srcFiles) {
  const rel = path.relative(ROOT, filePath);
  const content = fs.readFileSync(filePath, 'utf8');

  if (content.includes('dangerouslySetInnerHTML') || /\binnerHTML\s*=/.test(content)) {
    fail(`Possível injeção de HTML bruto encontrada em ${rel}`);
  }
  if (/AIza[0-9A-Za-z\-_]{30,}/.test(content)) {
    fail(`Possível chave de API hardcoded encontrada em ${rel}`);
  }
  if (/service_role/i.test(content) && !/^\s*(\/\/|\*)/m.test(content)) {
    fail(`Referência suspeita a service_role no frontend: ${rel}`);
  }
  if (/G-[A-Z0-9]{8,12}/.test(content) && !rel.endsWith('ga4.ts')) {
    fail(`Possível ID GA4 hardcoded encontrado em ${rel}`);
  }

  // Check <img ...> tags have alt=
  const imgTags = [...content.matchAll(/<img\b[\s\S]*?>/g)];
  for (const match of imgTags) {
    if (!/\balt=/.test(match[0])) {
      fail(`Imagem sem atributo alt em ${rel}`);
    }
  }
}
if (failures.length === initialFailureCount) {
  pass(`Varredura de segurança e acessibilidade concluída sem falhas em ${srcFiles.length} arquivos.`);
}

// 6. Consent defaults check
const ga4 = read('src/services/analytics/ga4.ts');
if (ga4.includes("analytics_storage: 'denied'") && ga4.includes("ad_storage: 'denied'")) {
  pass('Google Consent Mode inicia com rastreamento negado por padrão.');
} else {
  fail('Google Consent Mode não define consentimento padrão negado.');
}

// 7. Supabase RLS check on migration
const migration = read('supabase/migrations/20260101000000_phase1_foundation.sql');
const expectedTables = [
  'profiles',
  'segments',
  'plans',
  'businesses',
  'business_members',
  'subscriptions',
  'customers',
  'services',
  'products',
  'transactions',
  'audit_logs',
];
const tablesWithoutRls = expectedTables.filter(
  (table) => !migration.includes(`alter table public.${table} enable row level security;`)
);
if (tablesWithoutRls.length === 0) {
  pass('RLS está habilitado em todas as 11 tabelas da migration inicial.');
} else {
  fail(`Tabelas sem RLS na migration: ${tablesWithoutRls.join(', ')}`);
}

// 8. Stage A database hardening migration & test suite checks
const hardeningPath = 'supabase/migrations/20260102000000_harden_rls_and_integrity.sql';
if (!exists(hardeningPath)) {
  fail(`Migration de endurecimento ausente: ${hardeningPath}`);
} else {
  const hardeningSql = read(hardeningPath);
  const requiredGuards = [
    ['fk_transactions_customer_same_business', 'FK composta cross-tenant em transactions'],
    ['uq_customers_id_business_id', 'UNIQUE composta em customers'],
    ['prevent_business_id_change', 'Trigger de imutabilidade de business_id'],
    ['protect_business_sensitive_fields', 'Proteção de owner_id/segment_id/is_active em businesses'],
    ['handle_business_created', 'Criação atômica do proprietário em business_members'],
    ['protect_last_business_owner', 'Proteção concorrente do último proprietário'],
    ['for update', 'Lock pessimista FOR UPDATE contra race condition'],
    ['protect_profile_identity_fields', 'Bloqueio de edição direta de profiles.email'],
    ['handle_auth_user_email_updated', 'Sincronização de email a partir de auth.users'],
    ['log_business_admin_change', 'Auditoria automática de businesses'],
    ['log_business_member_change', 'Auditoria automática de business_members'],
  ];
  const missingGuards = requiredGuards
    .filter(([token]) => !hardeningSql.includes(token))
    .map(([, label]) => label);
  if (missingGuards.length === 0) {
    pass('Migration de endurecimento contém todos os controles de integridade e RLS.');
  } else {
    fail(`Controles ausentes na migration de endurecimento: ${missingGuards.join('; ')}`);
  }
}

if (exists('supabase/tests/rls_security_tests.sql')) {
  const rlsTests = read('supabase/tests/rls_security_tests.sql');
  if (rlsTests.includes('begin;') && rlsTests.includes('rollback;')) {
    pass('Suíte de testes RLS SQL presente (execução segura em BEGIN...ROLLBACK).');
  } else {
    fail('Suíte de testes RLS SQL deve executar dentro de BEGIN...ROLLBACK.');
  }
} else {
  fail('Suíte de testes supabase/tests/rls_security_tests.sql ausente.');
}

const f1MigrationPath = 'supabase/migrations/20260103000000_stage_f1_businesses_core.sql';
if (!exists(f1MigrationPath)) {
  fail(`Migration da Etapa F1 ausente: ${f1MigrationPath}`);
} else {
  const f1Sql = read(f1MigrationPath);
  const f1Guards = [
    ['create_business_with_owner', 'RPC transacional create_business_with_owner'],
    ['get_business_members', 'RPC controlada get_business_members'],
    ['revoke all on function public.create_business_with_owner', 'Restrição de grants em create_business_with_owner'],
    ['revoke all on function public.get_business_members', 'Restrição de grants em get_business_members'],
    ['chk_businesses_state_uf', 'Constraint de UF em businesses'],
    ['chk_businesses_postal_code_digits', 'Constraint de CEP em businesses'],
  ];
  const missingF1 = f1Guards
    .filter(([token]) => !f1Sql.includes(token))
    .map(([, label]) => label);
  if (missingF1.length === 0) {
    pass('Migration da Etapa F1 contém RPCs transacionais, grants mínimos e constraints.');
  } else {
    fail(`Itens ausentes na migration da Etapa F1: ${missingF1.join('; ')}`);
  }
}

if (exists('supabase/tests/stage_f1_multi_tenant_tests.sql')) {
  const f1Tests = read('supabase/tests/stage_f1_multi_tenant_tests.sql');
  if (f1Tests.includes('begin;') && f1Tests.includes('rollback;')) {
    pass('Suíte de testes SQL da Etapa F1 presente (execução segura em BEGIN...ROLLBACK).');
  } else {
    fail('Suíte stage_f1_multi_tenant_tests.sql deve executar dentro de BEGIN...ROLLBACK.');
  }
} else {
  fail('Suíte supabase/tests/stage_f1_multi_tenant_tests.sql ausente.');
}

const f2MigrationPath = 'supabase/migrations/20260104000000_stage_f2_customers_module.sql';
if (!exists(f2MigrationPath)) {
  fail(`Migration da Etapa F2 ausente: ${f2MigrationPath}`);
} else {
  const f2Sql = read(f2MigrationPath);
  const f2Guards = [
    ['archived_at', 'Arquivamento lógico (archived_at) em customers'],
    ['phone_normalized', 'Coluna normalizada de telefone em customers'],
    ['customers_update_admin', 'Política RLS menor privilégio para UPDATE em customers'],
    ['customers_delete_owner', 'Política RLS restrita a owner para DELETE em customers'],
    ['log_customer_status_change', 'Auditoria sem PII de status de clientes'],
    ['search_business_customers', 'RPC parametrizada search_business_customers'],
    ['security invoker', 'search_business_customers executando como SECURITY INVOKER'],
    ['revoke all on function public.search_business_customers', 'Grants mínimos em search_business_customers'],
  ];
  const missingF2 = f2Guards
    .filter(([token]) => !f2Sql.includes(token))
    .map(([, label]) => label);
  if (missingF2.length === 0) {
    pass('Migration da Etapa F2 contém arquivamento lógico, RLS restrita e busca parametrizada.');
  } else {
    fail(`Itens ausentes na migration da Etapa F2: ${missingF2.join('; ')}`);
  }
}

if (exists('supabase/tests/stage_f2_customers_tests.sql')) {
  const f2Tests = read('supabase/tests/stage_f2_customers_tests.sql');
  if (f2Tests.includes('begin;') && f2Tests.includes('rollback;')) {
    pass('Suíte de testes SQL da Etapa F2 presente (execução segura em BEGIN...ROLLBACK).');
  } else {
    fail('Suíte stage_f2_customers_tests.sql deve executar dentro de BEGIN...ROLLBACK.');
  }
} else {
  fail('Suíte supabase/tests/stage_f2_customers_tests.sql ausente.');
}

const f3MigrationPath = 'supabase/migrations/20260105000000_stage_f3_catalog_and_inventory.sql';
if (!exists(f3MigrationPath)) {
  fail(`Migration da Etapa F3 ausente: ${f3MigrationPath}`);
} else {
  const f3Sql = read(f3MigrationPath);
  const f3Guards = [
    ['create table if not exists public.catalog_categories', 'Tabela catalog_categories'],
    ['create table if not exists public.inventory_movements', 'Tabela imutável inventory_movements'],
    ['alter table public.catalog_categories enable row level security;', 'RLS em catalog_categories'],
    ['alter table public.inventory_movements enable row level security;', 'RLS em inventory_movements'],
    ['fk_services_category_same_business', 'FK composta categoria-estabelecimento em services'],
    ['fk_products_category_same_business', 'FK composta categoria-estabelecimento em products'],
    ['fk_inventory_movements_product_same_business', 'FK composta produto-estabelecimento em inventory_movements'],
    ['protect_product_stock_quantity', 'Bloqueio de alteração direta de stock_quantity'],
    ['prevent_inventory_movement_mutation', 'Imutabilidade de inventory_movements'],
    ['record_inventory_movement', 'RPC atômica record_inventory_movement'],
    ['create_product_with_initial_stock', 'RPC atômica create_product_with_initial_stock'],
    ['search_business_services', 'RPC parametrizada search_business_services'],
    ['search_business_products', 'RPC parametrizada search_business_products'],
    ['search_business_categories', 'RPC parametrizada search_business_categories'],
    ['get_business_inventory_movements', 'RPC controlada get_business_inventory_movements'],
    ['for update', 'Lock pessimista FOR UPDATE em movimentações de estoque'],
    ['idempotency_key', 'Chave de idempotência contra duplicidade de estoque'],
  ];
  const missingF3 = f3Guards
    .filter(([token]) => !f3Sql.includes(token))
    .map(([, label]) => label);
  if (missingF3.length === 0) {
    pass('Migration da Etapa F3 contém catálogo, FK compostas, estoque atômico, idempotência e RLS.');
  } else {
    fail(`Itens ausentes na migration da Etapa F3: ${missingF3.join('; ')}`);
  }
}

if (exists('supabase/tests/stage_f3_catalog_inventory_tests.sql')) {
  const f3Tests = read('supabase/tests/stage_f3_catalog_inventory_tests.sql');
  if (f3Tests.includes('begin;') && f3Tests.includes('rollback;')) {
    pass('Suíte de testes SQL da Etapa F3 presente (execução segura em BEGIN...ROLLBACK).');
  } else {
    fail('Suíte stage_f3_catalog_inventory_tests.sql deve executar dentro de BEGIN...ROLLBACK.');
  }
} else {
  fail('Suíte supabase/tests/stage_f3_catalog_inventory_tests.sql ausente.');
}

const f4f5MigrationPath = 'supabase/migrations/20260106000000_stage_f4_f5_operations_and_dashboards.sql';
const f4f5Tables = [
  'business_hours',
  'business_unavailable_dates',
  'professionals',
  'professional_availability',
  'customer_pets',
  'customer_vehicles',
  'appointments',
  'appointment_items',
  'product_variants',
  'sales',
  'sale_items',
  'work_orders',
  'work_order_items',
  'dining_tables',
  'product_modifiers',
  'food_orders',
  'food_order_items',
];
if (!exists(f4f5MigrationPath)) {
  fail(`Migration das Etapas F4/F5 ausente: ${f4f5MigrationPath}`);
} else {
  const f4f5Sql = read(f4f5MigrationPath);
  const f4f5Guards = [
    ['btree_gist', 'Extensão btree_gist para bloqueio de conflito de horários'],
    ['excl_appointments_professional_no_overlap', 'Constraint EXCLUDE anti-conflito em appointments'],
    ['protect_variant_stock_quantity', 'Bloqueio de escrita direta em product_variants.stock_quantity'],
    ['create_appointment_atomic', 'RPC create_appointment_atomic'],
    ['reschedule_appointment_atomic', 'RPC reschedule_appointment_atomic'],
    ['change_appointment_status', 'RPC change_appointment_status'],
    ['record_variant_inventory_movement', 'RPC record_variant_inventory_movement'],
    ['create_sale_atomic', 'RPC create_sale_atomic'],
    ['cancel_sale_atomic', 'RPC cancel_sale_atomic'],
    ['create_work_order_atomic', 'RPC create_work_order_atomic'],
    ['add_work_order_item_atomic', 'RPC add_work_order_item_atomic'],
    ['remove_work_order_item_atomic', 'RPC remove_work_order_item_atomic'],
    ['change_work_order_status', 'RPC change_work_order_status'],
    ['create_food_order_atomic', 'RPC create_food_order_atomic'],
    ['change_food_order_status', 'RPC change_food_order_status'],
    ['get_business_dashboard_summary', 'RPC get_business_dashboard_summary'],
    ...f4f5Tables.map((t) => [`alter table public.${t} enable row level security;`, `RLS em ${t}`]),
  ];
  const missingF4F5 = f4f5Guards
    .filter(([token]) => !f4f5Sql.includes(token))
    .map(([, label]) => label);
  if (missingF4F5.length === 0) {
    pass('Migration das Etapas F4/F5 contém 17 novas tabelas com RLS, btree_gist e 13 RPCs atômicas.');
  } else {
    fail(`Itens ausentes na migration F4/F5: ${missingF4F5.join('; ')}`);
  }
}

if (exists('supabase/tests/stage_f4_f5_operations_tests.sql')) {
  const f4f5Tests = read('supabase/tests/stage_f4_f5_operations_tests.sql');
  if (f4f5Tests.includes('begin;') && f4f5Tests.includes('rollback;')) {
    pass('Suíte de testes SQL das Etapas F4/F5 presente (execução segura em BEGIN...ROLLBACK).');
  } else {
    fail('Suíte stage_f4_f5_operations_tests.sql deve executar dentro de BEGIN...ROLLBACK.');
  }
} else {
  fail('Suíte supabase/tests/stage_f4_f5_operations_tests.sql ausente.');
}

const f6MigrationPath = 'supabase/migrations/20260107000000_stage_f6_reports_and_audit.sql';
if (!exists(f6MigrationPath)) {
  fail(`Migration da Etapa F6 ausente: ${f6MigrationPath}`);
} else {
  const f6Sql = read(f6MigrationPath);
  const f6Guards = [
    ['prevent_audit_log_mutation', 'Imutabilidade de audit_logs via trigger'],
    ['trg_audit_logs_immutable', 'Trigger trg_audit_logs_immutable ativo em audit_logs'],
    ['log_variant_and_modifier_changes', 'Auditoria de preços/status em variações e modificadores'],
    ['get_business_operational_alerts', 'RPC get_business_operational_alerts'],
    ['get_business_audit_logs', 'RPC get_business_audit_logs'],
    ['log_report_export_audit', 'RPC log_report_export_audit'],
    ['get_business_report_data', 'RPC get_business_report_data'],
    ['revoke all on function public.get_business_report_data', 'Grants mínimos em get_business_report_data'],
    ['revoke all on function public.get_business_audit_logs', 'Grants mínimos em get_business_audit_logs'],
  ];
  const missingF6 = f6Guards
    .filter(([token]) => !f6Sql.includes(token))
    .map(([, label]) => label);
  if (f6Sql.includes('t.transaction_type')) {
    missingF6.push('Referência incorreta t.transaction_type (coluna correta é t.type)');
  }
  if (missingF6.length === 0) {
    pass('Migration da Etapa F6 contém auditoria imutável, triggers de preço e 4 RPCs com grants mínimos.');
  } else {
    fail(`Itens ausentes ou inválidos na migration F6: ${missingF6.join('; ')}`);
  }
}

if (exists('supabase/tests/stage_f6_reports_and_audit_tests.sql')) {
  const f6Tests = read('supabase/tests/stage_f6_reports_and_audit_tests.sql');
  if (f6Tests.includes('begin;') && f6Tests.includes('rollback;')) {
    pass('Suíte de testes SQL da Etapa F6 presente (execução segura em BEGIN...ROLLBACK).');
  } else {
    fail('Suíte stage_f6_reports_and_audit_tests.sql deve executar dentro de BEGIN...ROLLBACK.');
  }
} else {
  fail('Suíte supabase/tests/stage_f6_reports_and_audit_tests.sql ausente.');
}

// 9. Complete Supabase TypeScript definitions check
const dbTypes = read('src/services/supabase/database.types.ts');
const allTypedTables = [
  ...expectedTables,
  'catalog_categories',
  'inventory_movements',
  ...f4f5Tables,
  'appointment_queue_counters',
];
const untypedTables = allTypedTables.filter(
  (table) => !new RegExp(`^\\s{6}${table}:\\s*\\{`, 'm').test(dbTypes)
);
if (untypedTables.length === 0) {
  pass(`Todas as ${allTypedTables.length} tabelas estão tipadas em src/services/supabase/database.types.ts.`);
} else {
  fail(`Tabelas ausentes em database.types.ts: ${untypedTables.join(', ')}`);
}

// 9b. Stage H1.5-H1.8 integrity migration & test suite checks
const h15MigrationPath = 'supabase/migrations/20260109000000_stage_h1_5_to_h1_8_appointments_integrity.sql';
if (!exists(h15MigrationPath)) {
  fail(`Migration H1.5-H1.8 ausente: ${h15MigrationPath}`);
} else {
  const h15Sql = read(h15MigrationPath);
  const h15Guards = [
    ['fk_appointments_pet_same_customer', 'FK composta cliente-pet em appointments'],
    ['fk_appointments_vehicle_same_customer', 'FK composta cliente-veículo em appointments'],
    ['fk_work_orders_vehicle_same_customer', 'FK composta cliente-veículo em work_orders'],
    ['appointment_queue_counters', 'Tabela atômica appointment_queue_counters'],
    ['alter table public.appointment_queue_counters enable row level security;', 'RLS em appointment_queue_counters'],
    ['uq_appointments_business_queue_date_number', 'Índice único de fila diária'],
    ['allocate_appointment_queue_number', 'Função interna de alocação atômica de fila'],
    ['Horário de funcionamento não configurado', 'Fail-closed em assert_appointment_availability'],
    ['identificadores duplicados', 'Rejeição de serviços duplicados em create_appointment_atomic'],
  ];
  const missingH15 = h15Guards
    .filter(([token]) => !h15Sql.includes(token))
    .map(([, label]) => label);
  if (missingH15.length === 0) {
    pass('Migration H1.5-H1.8 contém FKs compostas, fila atômica, disponibilidade fail-closed e validação completa de serviços.');
  } else {
    fail(`Itens ausentes na migration H1.5-H1.8: ${missingH15.join('; ')}`);
  }
}

if (exists('supabase/tests/stage_h1_5_to_h1_8_tests.sql')) {
  const h15Tests = read('supabase/tests/stage_h1_5_to_h1_8_tests.sql');
  if (h15Tests.includes('begin;') && h15Tests.includes('rollback;')) {
    pass('Suíte de testes SQL H1.5-H1.8 presente (execução segura em BEGIN...ROLLBACK).');
  } else {
    fail('Suíte stage_h1_5_to_h1_8_tests.sql deve executar dentro de BEGIN...ROLLBACK.');
  }
} else {
  fail('Suíte supabase/tests/stage_h1_5_to_h1_8_tests.sql ausente.');
}

// 9c. HTTP security headers configuration check (Stage H3)
for (const headerFile of ['public/_headers', 'vercel.json']) {
  if (!exists(headerFile)) {
    fail(`Arquivo de cabeçalhos HTTP ausente: ${headerFile}`);
  } else {
    const content = read(headerFile);
    const requiredHeaders = [
      'Content-Security-Policy',
      'Strict-Transport-Security',
      'X-Content-Type-Options',
      'X-Frame-Options',
      'Referrer-Policy',
      'Permissions-Policy',
    ];
    const missingHeaders = requiredHeaders.filter((h) => !content.includes(h));
    if (missingHeaders.length === 0) {
      pass(`Cabeçalhos HTTP de segurança completos em ${headerFile}.`);
    } else {
      fail(`Cabeçalhos ausentes em ${headerFile}: ${missingHeaders.join(', ')}`);
    }
  }
}

// 10. Stage B route protection & safe redirect checks
const appRouter = read('src/app/routes/AppRouter.tsx');
const protectedRouteKeys = [
  'APP_ROUTES.onboardingSegment',
  'APP_ROUTES.onboardingBusiness',
  'APP_ROUTES.dashboard',
  'APP_ROUTES.businesses',
  'APP_ROUTES.customers',
  'APP_ROUTES.services',
  'APP_ROUTES.products',
  'APP_ROUTES.categories',
  'APP_ROUTES.inventory',
  'APP_ROUTES.appointments',
  'APP_ROUTES.sales',
  'APP_ROUTES.workOrders',
  'APP_ROUTES.foodOrders',
  'APP_ROUTES.reports',
  'APP_ROUTES.activity',
  'APP_ROUTES.team',
  'APP_ROUTES.settings',
];
const unguardedRoutes = protectedRouteKeys.filter((routeKey) => {
  const pattern = new RegExp(
    `path=\\{${routeKey.replace('.', '\\.')}\\}[\\s\\S]{0,160}<ProtectedRoute>`
  );
  return !pattern.test(appRouter);
});
if (unguardedRoutes.length === 0 && exists('src/app/routes/ProtectedRoute.tsx')) {
  pass('Todas as rotas privadas e de configuração estão protegidas por <ProtectedRoute>.');
} else {
  fail(`Rotas privadas sem <ProtectedRoute>: ${unguardedRoutes.join(', ')}`);
}

const loginPage = read('src/modules/auth/LoginPage.tsx');
if (loginPage.includes('sanitizeRedirectPath')) {
  pass('LoginPage valida redirecionamentos internos com sanitizeRedirectPath.');
} else {
  fail('LoginPage não utiliza sanitizeRedirectPath para evitar open redirect.');
}

// 11. Stage C stability & asset optimization checks
if (exists('src/app/ErrorBoundary.tsx') && read('src/App.tsx').includes('<ErrorBoundary')) {
  pass('ErrorBoundary global configurado em src/App.tsx.');
} else {
  fail('ErrorBoundary global ausente em src/App.tsx.');
}

const requiredPublicImages = [
  'public/images/hero-brevio-architecture.webp',
  'public/images/showcase-services-studio.webp',
  'public/images/showcase-commerce-space.webp',
  'public/images/og-brevio.jpg',
];
const missingPublicImages = requiredPublicImages.filter((p) => !exists(p));
if (missingPublicImages.length === 0) {
  pass('Todas as imagens otimizadas (WebP + OG JPEG) estão presentes em public/images/.');
} else {
  fail(`Imagens otimizadas ausentes: ${missingPublicImages.join(', ')}`);
}

// 12. Stage D GA4 SPA tracking, private blocking & error monitoring checks
if (
  ga4.includes('send_page_view: false') &&
  ga4.includes('ga-disable-') &&
  ga4.includes('isTrackablePublicRoute') &&
  appRouter.includes('<AnalyticsTracker />')
) {
  pass('GA4 SPA usa AnalyticsTracker, send_page_view: false, kill-switch e allowlist de rotas públicas.');
} else {
  fail('Configuração de proteção SPA do GA4 incompleta em ga4.ts ou AppRouter.tsx.');
}

if (
  exists('src/services/monitoring/errorMonitor.ts') &&
  read('src/App.tsx').includes('installGlobalErrorHandlers')
) {
  pass('Camada centralizada de monitoramento de erros instalada em src/App.tsx.');
} else {
  fail('Monitoramento global de erros ausente em src/App.tsx.');
}

// 13. Stage H4–H6 docs, sitemap, personal export & inactive Mercado Pago prep
for (const docPath of [
  'docs/DATA_RETENTION_AND_CONTINUITY.md',
  'docs/INCIDENT_RESPONSE_PLAN.md',
  'docs/MERCADO_PAGO_ARCHITECTURE.md',
  'src/services/privacy/dataExportService.ts',
  'src/services/billing/mercadoPagoContracts.ts',
]) {
  if (exists(docPath) && read(docPath).trim().length > 200) {
    pass(`Artefato H4–H6/billing presente: ${docPath}`);
  } else {
    fail(`Artefato H4–H6/billing ausente ou incompleto: ${docPath}`);
  }
}

if (exists('public/sitemap.xml')) {
  const sitemap = read('public/sitemap.xml');
  if (sitemap.includes('<urlset') && !sitemap.includes('/painel') && !sitemap.includes('/configuracoes')) {
    pass('public/sitemap.xml válido e sem rotas privadas.');
  } else {
    fail('public/sitemap.xml inválido ou expõe rotas privadas.');
  }
} else {
  fail('Arquivo public/sitemap.xml ausente.');
}

if (exists('supabase/functions/mercadopago-webhook/index.ts')) {
  const webhookFile = read('supabase/functions/mercadopago-webhook/index.ts');
  if (webhookFile.includes('export {};')) {
    pass('Webhook Mercado Pago permanece inativo (export {};) até validação HMAC/sandbox.');
  } else {
    fail('Webhook Mercado Pago alterado sem checklist de ativação.');
  }
}

// 14. Profile email sync corrective migration & honest psql test runner checks
const emailFixPath = 'supabase/migrations/20260110000000_fix_profile_email_sync_trigger.sql';
if (!exists(emailFixPath)) {
  fail(`Migration corretiva de sincronização de e-mail ausente: ${emailFixPath}`);
} else {
  const emailFixSql = read(emailFixPath);
  const codeOnly = emailFixSql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  const hasAntiPatterns =
    /\bsession_user\b/i.test(codeOnly) ||
    /auth\.uid\(\)\s+is\s+null/i.test(codeOnly) ||
    /current_setting\(/i.test(codeOnly) ||
    /\bdrop\s+trigger\b/i.test(codeOnly);
  const hasRequiredGuards =
    codeOnly.includes('pg_catalog.pg_get_userbyid') &&
    codeOnly.includes('current_user in') &&
    codeOnly.includes('from auth.users u') &&
    codeOnly.includes('revoke all on function public.handle_auth_user_email_updated()') &&
    codeOnly.includes('revoke all on function public.protect_profile_identity_fields()');

  if (!hasAntiPatterns && hasRequiredGuards) {
    pass('Migration corretiva 20260110000000 protege profiles.email sem session_user, auth.uid() is null, GUCs ou DROP TRIGGER.');
  } else {
    fail('Migration corretiva 20260110000000 contém padrão inseguro ou perdeu proteções obrigatórias.');
  }
}

if (exists('supabase/tests/README.md') && exists('supabase/tests/run_psql_tests.sh')) {
  pass('Documentação e runner psql (supabase/tests/README.md + run_psql_tests.sh) presentes.');
} else {
  fail('supabase/tests/README.md ou run_psql_tests.sh ausente.');
}

// 15. Strict pgTAP structural validation for all 8 SQL test suites
const pgTapSuites = [
  { file: 'supabase/tests/rls_security_tests.sql', expectedPlan: 21 },
  { file: 'supabase/tests/stage_f1_multi_tenant_tests.sql', expectedPlan: 13 },
  { file: 'supabase/tests/stage_f2_customers_tests.sql', expectedPlan: 15 },
  { file: 'supabase/tests/stage_f3_catalog_inventory_tests.sql', expectedPlan: 21 },
  { file: 'supabase/tests/stage_f4_f5_operations_tests.sql', expectedPlan: 18 },
  { file: 'supabase/tests/stage_f6_reports_and_audit_tests.sql', expectedPlan: 9 },
  { file: 'supabase/tests/stage_h1_integrity_tests.sql', expectedPlan: 13 },
  { file: 'supabase/tests/stage_h1_5_to_h1_8_tests.sql', expectedPlan: 21 },
];

let totalPlannedAssertions = 0;
let pgTapFailures = 0;
for (const suite of pgTapSuites) {
  if (!exists(suite.file)) {
    fail(`Suíte pgTAP ausente: ${suite.file}`);
    pgTapFailures += 1;
    continue;
  }
  const raw = read(suite.file);
  const code = raw
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  const lower = code.toLowerCase();

  const planMatch = lower.match(/select\s+plan\(\s*(\d+)\s*\)\s*;/);
  const actualPlan = planMatch ? Number(planMatch[1]) : null;
  const tapEntries = (code.match(/v_tap\s*:=\s*v_tap\s*\|\|\s*jsonb_build_array\(/g) || []).length;
  const emitIdx = lower.indexOf('return next ok(');
  const lastResetBeforeEmit = emitIdx >= 0 ? lower.lastIndexOf('reset role;', emitIdx) : -1;
  const hasAntiGuard =
    /\bdisable\s+trigger\b/i.test(code) ||
    /\bdisable\s+row\s+level\s+security\b/i.test(code);
  const hasBroadCatch = /\bexception\s+when\s+others\b/i.test(code);
  const hasFixedUuidOrDoNothing =
    /00000000-0000|aaaaaaaa-aaaa|bbbbbbbb-bbbb/i.test(code) ||
    /\bon\s+conflict\s*\(\s*id\s*\)\s+do\s+nothing\b/i.test(code);

  const issues = [];
  if (!lower.includes('begin;')) issues.push('sem begin;');
  if (!/set\s+local\s+search_path\s*=\s*extensions,\s*public,\s*pg_temp\s*;/.test(lower)) {
    issues.push('sem set local search_path = extensions, public, pg_temp;');
  }
  if (actualPlan === null) issues.push('sem select plan(N);');
  else if (actualPlan !== suite.expectedPlan) issues.push(`plan(${actualPlan}) != esperado(${suite.expectedPlan})`);
  if (tapEntries !== actualPlan) issues.push(`contagem v_tap (${tapEntries}) != plan(${actualPlan})`);
  if (emitIdx < 0) issues.push('sem return next ok(');
  if (lastResetBeforeEmit < 0) issues.push('sem reset role; antes de return next ok(');
  if (!/select\s+\*\s+from\s+finish\(\)\s*;/.test(lower)) issues.push('sem select * from finish();');
  if (!lower.includes('rollback;')) issues.push('sem rollback;');
  if (hasAntiGuard) issues.push('desativa trigger ou RLS');
  if (hasBroadCatch) issues.push('usa exception when others (risco de falso positivo)');
  if (hasFixedUuidOrDoNothing) issues.push('usa UUID fixo ou on conflict (id) do nothing');

  if (issues.length === 0) {
    totalPlannedAssertions += actualPlan;
  } else {
    pgTapFailures += 1;
    fail(`Suíte pgTAP inválida (${suite.file}): ${issues.join(', ')}`);
  }
}
if (pgTapFailures === 0) {
  pass(`Todas as ${pgTapSuites.length} suítes SQL estão em formato pgTAP válido (${totalPlannedAssertions} assertions planejadas; execução real em PostgreSQL pendente).`);
}

console.log(`\nResumo: ${checksPassed} verificações aprovadas, ${failures.length} falhas.`);
if (failures.length > 0) {
  process.exit(1);
}
