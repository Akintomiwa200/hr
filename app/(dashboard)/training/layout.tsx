import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import {
  PERFORMANCE_VIEW_ROLES,
  canCreateLearning,
  hasRole,
  roleLabel,
} from "@/lib/roles";
import { canAccessAnyNavItem } from "@/lib/permissions";
import { LearningWorkspaceNav } from "@/components/training/learning-workspace-nav";

export default async function TrainingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasRole(session.role, PERFORMANCE_VIEW_ROLES)) redirect("/dashboard");

  const isCreator = Array.isArray(session.permissions)
    ? canAccessAnyNavItem(
        session,
        [
          "training-assignments",
          "creator-studio",
          "creator-courses",
          "creator-paths",
          "creator-analytics",
          "creator-requests",
        ],
        true
      )
    : canCreateLearning(session.role);

  return (
    <div>
      <LearningWorkspaceNav
        roleLabel={roleLabel(session.role)}
        isCreator={isCreator}
        permissions={session.permissions}
      />
      {children}
    </div>
  );
}
