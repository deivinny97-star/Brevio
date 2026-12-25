import type { BusinessRole, OperationalCategoryLabel, SegmentDefinition } from '@/src/types/domain';

export interface BusinessPermissions {
  role: BusinessRole | null;
  canViewBusiness: boolean;
  canEditOperationalInfo: boolean;
  canChangeSegment: boolean;
  canArchiveBusiness: boolean;
  canManageOwnership: boolean;
  canViewMembers: boolean;
  canManageMembers: boolean;
  canViewCustomers: boolean;
  canCreateCustomers: boolean;
  canEditCustomers: boolean;
  canArchiveCustomers: boolean;
  canViewCatalog: boolean;
  canManageCatalog: boolean;
  canViewInventory: boolean;
  canMoveInventory: boolean;
  canViewOperations: boolean;
  canManageScheduleConfig: boolean;
  canManageAppointments: boolean;
  canCreateSales: boolean;
  canApplyDiscounts: boolean;
  canCancelOperations: boolean;
  canManageWorkOrders: boolean;
  canManageFoodOrders: boolean;
  canManageTablesConfig: boolean;
  canViewReports: boolean;
  canExportReports: boolean;
  canViewAuditLogs: boolean;
}

const NO_PERMISSIONS: BusinessPermissions = {
  role: null,
  canViewBusiness: false,
  canEditOperationalInfo: false,
  canChangeSegment: false,
  canArchiveBusiness: false,
  canManageOwnership: false,
  canViewMembers: false,
  canManageMembers: false,
  canViewCustomers: false,
  canCreateCustomers: false,
  canEditCustomers: false,
  canArchiveCustomers: false,
  canViewCatalog: false,
  canManageCatalog: false,
  canViewInventory: false,
  canMoveInventory: false,
  canViewOperations: false,
  canManageScheduleConfig: false,
  canManageAppointments: false,
  canCreateSales: false,
  canApplyDiscounts: false,
  canCancelOperations: false,
  canManageWorkOrders: false,
  canManageFoodOrders: false,
  canManageTablesConfig: false,
  canViewReports: false,
  canExportReports: false,
  canViewAuditLogs: false,
};

/**
 * Espelha as regras de papel aplicadas no PostgreSQL (RLS e triggers).
 * IMPORTANTE: usado exclusivamente para experiência de interface (UX).
 * Toda autorização real é imposta no banco de dados.
 */
export function getBusinessPermissions(role: BusinessRole | null | undefined): BusinessPermissions {
  if (!role) {
    return NO_PERMISSIONS;
  }

  switch (role) {
    case 'owner':
      return {
        role,
        canViewBusiness: true,
        canEditOperationalInfo: true,
        canChangeSegment: true,
        canArchiveBusiness: true,
        canManageOwnership: true,
        canViewMembers: true,
        canManageMembers: true,
        canViewCustomers: true,
        canCreateCustomers: true,
        canEditCustomers: true,
        canArchiveCustomers: true,
        canViewCatalog: true,
        canManageCatalog: true,
        canViewInventory: true,
        canMoveInventory: true,
        canViewOperations: true,
        canManageScheduleConfig: true,
        canManageAppointments: true,
        canCreateSales: true,
        canApplyDiscounts: true,
        canCancelOperations: true,
        canManageWorkOrders: true,
        canManageFoodOrders: true,
        canManageTablesConfig: true,
        canViewReports: true,
        canExportReports: true,
        canViewAuditLogs: true,
      };
    case 'manager':
      return {
        role,
        canViewBusiness: true,
        canEditOperationalInfo: true,
        canChangeSegment: false,
        canArchiveBusiness: false,
        canManageOwnership: false,
        canViewMembers: true,
        canManageMembers: false,
        canViewCustomers: true,
        canCreateCustomers: true,
        canEditCustomers: true,
        canArchiveCustomers: true,
        canViewCatalog: true,
        canManageCatalog: true,
        canViewInventory: true,
        canMoveInventory: true,
        canViewOperations: true,
        canManageScheduleConfig: true,
        canManageAppointments: true,
        canCreateSales: true,
        canApplyDiscounts: true,
        canCancelOperations: true,
        canManageWorkOrders: true,
        canManageFoodOrders: true,
        canManageTablesConfig: true,
        canViewReports: true,
        canExportReports: true,
        canViewAuditLogs: true,
      };
    case 'staff':
      return {
        role,
        canViewBusiness: true,
        canEditOperationalInfo: false,
        canChangeSegment: false,
        canArchiveBusiness: false,
        canManageOwnership: false,
        canViewMembers: true,
        canManageMembers: false,
        canViewCustomers: true,
        canCreateCustomers: true,
        canEditCustomers: false,
        canArchiveCustomers: false,
        canViewCatalog: true,
        canManageCatalog: false,
        canViewInventory: true,
        canMoveInventory: false,
        canViewOperations: true,
        canManageScheduleConfig: false,
        canManageAppointments: true,
        canCreateSales: true,
        canApplyDiscounts: false,
        canCancelOperations: false,
        canManageWorkOrders: true,
        canManageFoodOrders: true,
        canManageTablesConfig: false,
        canViewReports: false,
        canExportReports: false,
        canViewAuditLogs: false,
      };
    default:
      return NO_PERMISSIONS;
  }
}

/**
 * Traduz a classificação interna do segmento para rótulo operacional legível,
 * sem jamais expor códigos internos (A/B/C/D) ao usuário final.
 */
export function getSegmentOperationalCategory(
  segment: Pick<SegmentDefinition, 'internalGroup'> | null | undefined
): OperationalCategoryLabel | null {
  if (!segment) return null;
  switch (segment.internalGroup) {
    case 'A':
      return 'Serviços e agendamentos';
    case 'B':
      return 'Comércio';
    case 'C':
      return 'Operações';
    case 'D':
      return 'Alimentação';
    default:
      return null;
  }
}
