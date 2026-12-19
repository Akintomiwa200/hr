import { getPlatformRbacSnapshot } from "@/lib/platform-rbac";
import { hasPlatformPermission, requirePlatformPermission } from "@/lib/platform-control";
import { PlatformRbacModule } from "@/components/admin/platform-rbac-module";

export default async function PlatformPermissionsPage() {
  const session = await requirePlatformPermission("platform.rbac.view");
  const snapshot = await getPlatformRbacSnapshot();

  return (
    <PlatformRbacModule
      initialSnapshot={snapshot}
      currentUserId={session.id}
      canManageRbac={hasPlatformPermission(session, "platform.rbac.manage")}
      canManageStaff={hasPlatformPermission(session, "platform.staff.manage")}
    />
  );
}
