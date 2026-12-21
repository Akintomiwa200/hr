/** Permissions for platform pages, including their detail routes. */
const PLATFORM_PAGE_PERMISSIONS: [string, string][] = [
  ["/admin/control/audit-trail", "platform.audit.view"],
  ["/admin/control/impersonation", "platform.impersonation.view"],
  ["/admin/control/staff", "platform.staff.view"],
  ["/admin/control/permissions", "platform.rbac.view"],
  ["/admin/control/usage", "platform.usage.view"],
  ["/admin/control/ledger", "platform.ledger.view"],
  ["/admin/control/credits", "platform.credits.manage"],
  ["/admin/control/dunning", "platform.dunning.manage"],
  ["/admin/control/integrations", "platform.integrations.manage"],
  ["/admin/control/feature-flags", "platform.flags.manage"],
  ["/admin/control/templates", "platform.templates.manage"],
  ["/admin/control/demo-requests", "platform.demo_requests.respond"],
  ["/admin/control/broadcasts", "platform.broadcasts.send"],
  ["/admin/control/accounts", "platform.crm.manage"],
  ["/admin/control/delivery-logs", "platform.delivery.view"],
  ["/admin/control/health", "platform.health.view"],
  ["/admin/control/database", "platform.database.view"],
  ["/admin/control/backups", "platform.backups.manage"],
  ["/admin/control/security", "platform.security.manage"],
  ["/admin/control/privacy", "platform.privacy.manage"],
  ["/admin/companies", "platform.companies.view"],
  ["/admin/users", "platform.users.view"],
  ["/admin/billing", "platform.billing.view"],
  ["/admin/settings", "platform.settings.manage"],
  ["/admin/activity", "platform.activity.view"],
];

export function platformPagePermission(pathname: string) {
  return PLATFORM_PAGE_PERMISSIONS.find(([path]) => pathname === path || pathname.startsWith(`${path}/`))?.[1];
}
