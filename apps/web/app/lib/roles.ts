import { ADMIN_ROLES, type Role } from "@dtp/shared/core";

/** Staff and admins can open the dashboard (the API checks the role again on every request). */
export function canUseDashboard(role: Role | undefined | null): boolean {
  return role != null && (ADMIN_ROLES as readonly Role[]).includes(role);
}
