import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { APP_ROUTES } from '@/src/types/routes';
import { LEGACY_ROUTE_REDIRECTS } from '@/src/app/navigation/segmentNavigation';
import { HomePage } from '@/src/modules/landing/HomePage';
import { CookieConsentBanner } from '@/src/components/privacy/CookieConsentBanner';
import { Spinner } from '@/src/components/ui';
import { ErrorBoundary } from '@/src/app/ErrorBoundary';
import { AnalyticsTracker } from '@/src/components/analytics/AnalyticsTracker';
import { ProtectedRoute } from './ProtectedRoute';
import { ScrollToHash } from './ScrollToHash';

// Páginas carregadas sob demanda (Home permanece no bundle inicial para LCP imediato)
const PlansPage = lazy(() =>
  import('@/src/modules/subscriptions/PlansPage').then((m) => ({ default: m.PlansPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('@/src/modules/legal/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const CookiesPolicyPage = lazy(() =>
  import('@/src/modules/legal/CookiesPolicyPage').then((m) => ({ default: m.CookiesPolicyPage }))
);
const ContactPage = lazy(() =>
  import('@/src/modules/legal/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const ConfirmationPage = lazy(() =>
  import('@/src/modules/legal/ConfirmationPage').then((m) => ({ default: m.ConfirmationPage }))
);
const DesignSystemPage = lazy(() =>
  import('@/src/modules/design-system/DesignSystemPage').then((m) => ({
    default: m.DesignSystemPage,
  }))
);
const LoginPage = lazy(() =>
  import('@/src/modules/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('@/src/modules/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('@/src/modules/auth/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  }))
);
const ResetPasswordPage = lazy(() =>
  import('@/src/modules/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const SegmentSelectionPage = lazy(() =>
  import('@/src/modules/businesses/SegmentSelectionPage').then((m) => ({
    default: m.SegmentSelectionPage,
  }))
);
const BusinessSetupPage = lazy(() =>
  import('@/src/modules/businesses/BusinessSetupPage').then((m) => ({
    default: m.BusinessSetupPage,
  }))
);
const DashboardPage = lazy(() =>
  import('@/src/modules/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const BusinessesPage = lazy(() =>
  import('@/src/modules/businesses/BusinessesPage').then((m) => ({ default: m.BusinessesPage }))
);
const CustomersPage = lazy(() =>
  import('@/src/modules/customers/CustomersPage').then((m) => ({ default: m.CustomersPage }))
);
const CustomerDetailPage = lazy(() =>
  import('@/src/modules/customers/CustomerDetailPage').then((m) => ({
    default: m.CustomerDetailPage,
  }))
);
const ServicesPage = lazy(() =>
  import('@/src/modules/catalog/ServicesPage').then((m) => ({ default: m.ServicesPage }))
);
const ProductsPage = lazy(() =>
  import('@/src/modules/catalog/ProductsPage').then((m) => ({ default: m.ProductsPage }))
);
const CategoriesPage = lazy(() =>
  import('@/src/modules/catalog/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const InventoryPage = lazy(() =>
  import('@/src/modules/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const AppointmentsPage = lazy(() =>
  import('@/src/modules/operations/AppointmentsPage').then((m) => ({
    default: m.AppointmentsPage,
  }))
);
const SalesPage = lazy(() =>
  import('@/src/modules/operations/SalesPage').then((m) => ({ default: m.SalesPage }))
);
const WorkOrdersPage = lazy(() =>
  import('@/src/modules/operations/WorkOrdersPage').then((m) => ({ default: m.WorkOrdersPage }))
);
const FoodOrdersPage = lazy(() =>
  import('@/src/modules/operations/FoodOrdersPage').then((m) => ({ default: m.FoodOrdersPage }))
);
const BusinessMembersPage = lazy(() =>
  import('@/src/modules/businesses/BusinessMembersPage').then((m) => ({
    default: m.BusinessMembersPage,
  }))
);
const ReportsPage = lazy(() =>
  import('@/src/modules/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const ActivityLogPage = lazy(() =>
  import('@/src/modules/reports/ActivityLogPage').then((m) => ({ default: m.ActivityLogPage }))
);
const SettingsPage = lazy(() =>
  import('@/src/modules/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const NotFoundPage = lazy(() =>
  import('./NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-[#101114] px-6 text-[#F4F4F5]"
      aria-live="polite"
    >
      <Spinner label="Carregando página..." />
    </div>
  );
}

function AppRoutes() {
  const location = useLocation();

  return (
    <ErrorBoundary scope="route" resetKey={location.pathname}>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          {/* Site público (indexável) */}
          <Route path={APP_ROUTES.home} element={<HomePage />} />
          <Route path={APP_ROUTES.plans} element={<PlansPage />} />
          <Route path={APP_ROUTES.privacy} element={<PrivacyPolicyPage />} />
          <Route path={APP_ROUTES.cookies} element={<CookiesPolicyPage />} />
          <Route path={APP_ROUTES.contact} element={<ContactPage />} />

          {/* Confirmação e catálogo técnico (noindex) */}
          <Route path={APP_ROUTES.confirmation} element={<ConfirmationPage />} />
          <Route path={APP_ROUTES.designSystem} element={<DesignSystemPage />} />

          {/* Autenticação (noindex) */}
          <Route path={APP_ROUTES.login} element={<LoginPage />} />
          <Route path={APP_ROUTES.register} element={<RegisterPage />} />
          <Route path={APP_ROUTES.forgotPassword} element={<ForgotPasswordPage />} />
          <Route path={APP_ROUTES.resetPassword} element={<ResetPasswordPage />} />

          {/* Configuração inicial protegida (noindex) */}
          <Route
            path={APP_ROUTES.onboardingSegment}
            element={
              <ProtectedRoute>
                <SegmentSelectionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.onboardingBusiness}
            element={
              <ProtectedRoute>
                <BusinessSetupPage />
              </ProtectedRoute>
            }
          />

          {/* Aplicação privada protegida (noindex) */}
          <Route
            path={APP_ROUTES.dashboard}
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.businesses}
            element={
              <ProtectedRoute>
                <BusinessesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.customers}
            element={
              <ProtectedRoute>
                <CustomersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={`${APP_ROUTES.customers}/:customerId`}
            element={
              <ProtectedRoute>
                <CustomerDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.services}
            element={
              <ProtectedRoute>
                <ServicesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.products}
            element={
              <ProtectedRoute>
                <ProductsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.categories}
            element={
              <ProtectedRoute>
                <CategoriesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.inventory}
            element={
              <ProtectedRoute>
                <InventoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.appointments}
            element={
              <ProtectedRoute>
                <AppointmentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.sales}
            element={
              <ProtectedRoute>
                <SalesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.workOrders}
            element={
              <ProtectedRoute>
                <WorkOrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.foodOrders}
            element={
              <ProtectedRoute>
                <FoodOrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.reports}
            element={
              <ProtectedRoute>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.activity}
            element={
              <ProtectedRoute>
                <ActivityLogPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.team}
            element={
              <ProtectedRoute>
                <BusinessMembersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path={APP_ROUTES.settings}
            element={
              <ProtectedRoute>
                <SettingsPage />
              </ProtectedRoute>
            }
          />

          {/* Compatibilidade de caminhos legados dos manifests (protegidos) */}
          {LEGACY_ROUTE_REDIRECTS.map((redirect) => (
            <Route
              key={redirect.from}
              path={redirect.from}
              element={
                <ProtectedRoute>
                  <Navigate to={redirect.to} replace />
                </ProtectedRoute>
              }
            />
          ))}

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <ScrollToHash />
      <AnalyticsTracker />
      <AppRoutes />
      <CookieConsentBanner />
    </BrowserRouter>
  );
}
