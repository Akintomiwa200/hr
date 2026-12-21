import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getNavAccessRedirect } from "@/lib/nav-access";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { NavProvider } from "@/components/layout/nav-provider";
import { CurrencyProvider } from "@/components/providers/currency-provider";
// DEMO MODE: payment gates disabled — see comment.md to re-enable.
// import { LockGate } from "@/components/subscription/lock-gate";
// import { PlanFeatureGate } from "@/components/gates/plan-feature-gate";
import { prisma } from "@/lib/prisma";
import { getNavSummary } from "@/lib/nav-summary";
import { getAppCurrencyCode } from "@/lib/currency-server";
import { isBonusModuleEnabled } from "@/lib/bonuses/settings";
import { hasPlatformPermission } from "@/lib/platform-control";
import { platformPagePermission } from "@/lib/platform-page-access";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const pathname = (await headers()).get("x-pathname") ?? "";
  const platformPermission = platformPagePermission(pathname);
  if (session.role === "SUPER_ADMIN" && platformPermission && !hasPlatformPermission(session, platformPermission)) redirect("/dashboard");
  const deniedRedirect = pathname
    ? getNavAccessRedirect(session, pathname)
    : null;
  if (deniedRedirect) redirect(deniedRedirect);

  const firstName = session.firstName || "User";
  const lastName = session.lastName || "";
  const [navSummary, currencyCode, company, bonusesEnabled, employeeProfile] = await Promise.all([
    getNavSummary(session),
    getAppCurrencyCode(),
    session.companyId
      ? prisma.company.findUnique({
          where: { id: session.companyId },
          select: { name: true, logo: true, updatedAt: true, isLocked: true, plan: true },
        })
      : Promise.resolve(null),
    isBonusModuleEnabled(session.companyId),
    session.employeeId
      ? prisma.employee.findUnique({
          where: { id: session.employeeId },
          select: { avatar: true },
        })
      : Promise.resolve(null),
  ]);

// DEMO MODE: payment gates disabled — see comment.md to re-enable.
// const companyLocked = session.companyId ? !!company?.isLocked : false;
// const companyPlan = company?.plan ?? null;

// DEMO MODE: locked-workspace screen disabled — see comment.md to re-enable.
// Locked workspaces only expose the subscription setup screen until a plan
// is tied to the account — the gate unlocks in real time via SSE.
// if (companyLocked) {
//   return (
//     <CurrencyProvider currencyCode={currencyCode}>
//       <NavProvider initialSummary={navSummary}>
//         <LockGate initiallyLocked>{children}</LockGate>
//       </NavProvider>
//     </CurrencyProvider>
//   );
// }

  // Cache-bust the logo URL so a re-uploaded image is fetched, not a cached copy.
  // Data URIs (Cloudinary fallback) must stay untouched or the image breaks.
  const companyLogo = company?.logo
    ? company.logo.startsWith("data:")
      ? company.logo
      : `${company.logo}${company.logo.includes("?") ? "&" : "?"}v=${new Date(company.updatedAt).getTime()}`
    : null;

  return (
    <CurrencyProvider currencyCode={currencyCode}>
      <NavProvider initialSummary={navSummary}>
        <DashboardShell
          role={session.role}
          permissions={session.permissions}
          userId={session.id}
          userName={`${firstName} ${lastName}`}
          userEmail={session.email}
          firstName={firstName}
          lastName={lastName}
          employeeId={session.employeeId}
          avatarUrl={employeeProfile?.avatar ?? session.avatar ?? null}
          companyName={company?.name}
          companyLogo={companyLogo}
          bonusesEnabled={bonusesEnabled}
          chatEnabled={Boolean(session.companyId)}
          platformContext={session.platformContext}
        >
          {/* DEMO MODE: plan/feature gate disabled — see comment.md to re-enable. */}
          {/* <PlanFeatureGate planId={session.companyId ? companyPlan : null}> */}
          {children}
          {/* </PlanFeatureGate> */}
        </DashboardShell>
      </NavProvider>
    </CurrencyProvider>
  );
}
