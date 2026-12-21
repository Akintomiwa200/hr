import { getPlatformRbacSnapshot } from "@/lib/platform-rbac";
import { isPlatformOwner, requirePlatformPermission } from "@/lib/platform-control";
import { PlatformStaffDirectory } from "@/components/admin/platform-staff-directory";
import { PageLiveRefresh } from "@/components/dashboard/page-live-refresh";

export default async function PlatformStaffPage() {
  const session = await requirePlatformPermission("platform.staff.view");
  const snapshot = await getPlatformRbacSnapshot();
  const roles = snapshot.roles.filter((role) => role.isActive && role.name !== "super_admin" &&
    !role.permissions.includes("platform.staff.manage") && !role.permissions.includes("platform.rbac.manage"));

  return <div className="w-full space-y-5">
    <PageLiveRefresh types={["dashboard_updated", "settings_updated", "audit_updated"]} />
    <PlatformStaffDirectory staff={snapshot.staff} roles={roles} canManage={isPlatformOwner(session)} currentUserId={session.id} />
  </div>;
}
