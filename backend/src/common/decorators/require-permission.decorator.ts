import { SetMetadata } from '@nestjs/common';

export type PermissionActionFlag =
  | 'can_add'
  | 'can_edit'
  | 'can_delete'
  | 'can_view'
  | 'can_print'
  | 'can_import'
  | 'can_export'
  | 'can_approve'
  | 'can_report';

export interface RequiredPermissionMetadata {
  moduleKey: string;
  action?: PermissionActionFlag;
  legacyKey?: string;
}

export const REQUIRE_PERMISSION_KEY = 'require_permission';

/**
 * Enforces either granular module/action permission:
 *   @RequirePermission('REPORT_PURCHASE_OUTSTANDING', 'can_export')
 * or legacy permission strings:
 *   @RequirePermission('masters_view')
 */
export const RequirePermission = (
  moduleOrLegacyKey: string,
  action?: PermissionActionFlag,
) => {
  const metadata: RequiredPermissionMetadata = action
    ? { moduleKey: moduleOrLegacyKey, action }
    : { moduleKey: moduleOrLegacyKey, legacyKey: moduleOrLegacyKey };

  return SetMetadata(REQUIRE_PERMISSION_KEY, metadata);
};
