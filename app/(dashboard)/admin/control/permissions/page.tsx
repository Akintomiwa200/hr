import { getPlatformRbacSnapshot } from "@/lib/platform-rbac";
import { isPlatformOwner, requirePlatformPermission } from "@/lib/platform-control";
import { PlatformRbacModule } from "@/components/admin/platform-rbac-module";

export default async function PlatformPermissionsPage() {
  const session = await requirePlatformPermission("platform.rbac.view");
  const snapshot = await getPlatformRbacSnapshot();

  return (
    <PlatformRbacModule
      initialSnapshot={snapshot}
      currentUserId={session.id}
      canManageRbac={isPlatformOwner(session)}
      canManageStaff={isPlatformOwner(session)}
    />
  );
}
