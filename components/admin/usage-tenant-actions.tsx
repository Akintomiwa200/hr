"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Save, ShieldCheck, Sparkles, Unlock } from "lucide-react";
import { notify, readApiError } from "@/lib/toast";
import { SUBSCRIPTION_PLANS, getPlan, planLabel } from "@/lib/subscription-plans";

const statuses = ["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED"] as const;
const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-[12.5px] focus:border-[#7B61FF] focus:outline-none focus:ring-2 focus:ring-[#7B61FF]/20";

type Props = {
  companyId: string;
  companyName: string;
  plan: string;
  subscriptionStatus: string;
  billingEmail: string | null;
  isActive: boolean;
  isLocked: boolean;
  usedSeats: number;
  allowance: number | null;
};

function smallestPlanForUsage(usedSeats: number) {
  const ordered = SUBSCRIPTION_PLANS.filter((p) => p.id !== "enterprise").sort(
    (a, b) => a.maxEmployees - b.maxEmployees
  );
  const fit = ordered.find((p) => p.maxEmployees >= usedSeats);
  return fit?.id ?? "enterprise";
}

export function UsageTenantActions({
  companyId,
  companyName,
  plan: initialPlan,
  subscriptionStatus: initialStatus,
  billingEmail: initialBillingEmail,
  isActive: initialIsActive,
  isLocked: initialIsLocked,
  usedSeats,
  allowance,
}: Props) {
  const router = useRouter();
  const [plan, setPlan] = useState(initialPlan);
  const [subscriptionStatus, setSubscriptionStatus] = useState(initialStatus);
  const [billingEmail, setBillingEmail] = useState(initialBillingEmail ?? "");
  const [isActive, setIsActive] = useState(initialIsActive);
  const [isLocked, setIsLocked] = useState(initialIsLocked);
  const [busy, setBusy] = useState<string | null>(null);

  const selectedPlan = getPlan(plan);
  const selectedAllowance = selectedPlan.maxEmployees >= 999_999 ? null : selectedPlan.maxEmployees;
  const willOverLimit = selectedAllowance !== null && usedSeats > selectedAllowance;
  const recommendedPlan = useMemo(() => smallestPlanForUsage(usedSeats), [usedSeats]);

  async function patchCompany(body: Record<string, unknown>, success: string) {
    const res = await fetch(`/api/admin/companies/${companyId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      notify.error(await readApiError(res, "Update failed"));
      return false;
    }
    notify.success(success);
    router.refresh();
    return true;
  }

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } catch {
      notify.error("Update failed");
    } finally {
      setBusy(null);
    }
  }

  async function saveChanges() {
    await run("save", async () => {
      const body: Record<string, unknown> = {};
      if (plan !== initialPlan) body.planId = plan;
      if (subscriptionStatus !== initialStatus) body.subscriptionStatus = subscriptionStatus;
      const nextEmail = billingEmail.trim();
      if (nextEmail !== (initialBillingEmail ?? "")) body.billingEmail = nextEmail;
      if (Object.keys(body).length === 0) {
        notify.info("No billing changes to save");
        return;
      }
      await patchCompany(body, "Usage/billing settings updated");
    });
  }

  async function applyRecommended() {
    setPlan(recommendedPlan);
    setSubscriptionStatus("ACTIVE");
    await run("fit", async () => {
      await patchCompany(
        { planId: recommendedPlan, subscriptionStatus: "ACTIVE" },
        `Plan adjusted to ${planLabel(recommendedPlan)}`
      );
    });
  }

  async function toggleLock() {
    await run("lock", async () => {
      const next = !isLocked;
      if (await patchCompany({ isLocked: next }, next ? "Workspace locked" : "Workspace unlocked")) {
        setIsLocked(next);
      }
    });
  }

  async function toggleActive() {
    await run("active", async () => {
      const next = !isActive;
      if (await patchCompany({ isActive: next }, next ? "Company activated" : "Company deactivated")) {
        setIsActive(next);
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <h2 className="text-[13px] font-semibold text-gray-900">Adjust allowance / plan</h2>
        <p className="mt-1 text-[12px] text-gray-500">
          Change the plan to increase or reduce this tenant&apos;s seat allowance. The user/profile count is live.
        </p>

        <div className="mt-4 space-y-3">
          <label className="block space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Plan (allowance)</span>
            <select value={plan} disabled={!!busy} onChange={(e) => setPlan(e.target.value)} className={inputClass}>
              {SUBSCRIPTION_PLANS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name} {option.maxEmployees >= 999_999 ? "(Unlimited)" : `(${option.maxEmployees} seats)`}
                </option>
              ))}
            </select>
          </label>

          <div className="rounded-xl bg-gray-50 px-3 py-3 text-[12px] text-gray-600">
            <div className="flex items-center justify-between gap-3">
              <span>Current usage</span>
              <span className="font-semibold text-gray-900">{usedSeats.toLocaleString("en-NG")} users</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span>Selected allowance</span>
              <span className={`font-semibold ${willOverLimit ? "text-rose-600" : "text-gray-900"}`}>
                {selectedAllowance === null ? "Unlimited" : selectedAllowance.toLocaleString("en-NG")}
              </span>
            </div>
            {willOverLimit && (
              <p className="mt-2 text-[11px] text-rose-600">
                This plan is below current usage. Saving it will mark the tenant as over limit.
              </p>
            )}
          </div>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Subscription status</span>
            <select
              value={subscriptionStatus}
              disabled={!!busy}
              onChange={(e) => setSubscriptionStatus(e.target.value)}
              className={inputClass}
            >
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500">Billing email</span>
            <input
              type="email"
              value={billingEmail}
              disabled={!!busy}
              onChange={(e) => setBillingEmail(e.target.value)}
              className={inputClass}
              placeholder="billing@company.com"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={saveChanges}
            disabled={!!busy}
            className="inline-flex items-center gap-2 rounded-xl bg-[#7B61FF] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#6c53f0] disabled:opacity-60"
          >
            {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save changes
          </button>
          <button
            type="button"
            onClick={applyRecommended}
            disabled={!!busy}
            className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-[12px] font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-60"
            title={`Sets the smallest plan that fits ${usedSeats} users`}
          >
            {busy === "fit" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Fit plan to usage
          </button>
        </div>
        <p className="mt-2 text-[11px] text-gray-400">
          Recommended for current usage: {planLabel(recommendedPlan)}.
        </p>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <h2 className="text-[13px] font-semibold text-gray-900">Access controls</h2>
        <p className="mt-1 text-[12px] text-gray-500">
          Lock or deactivate {companyName} when billing/usage issues need to block access.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={toggleLock}
            disabled={!!busy}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[12px] font-semibold disabled:opacity-60 ${
              isLocked
                ? "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                : "border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
            }`}
          >
            {busy === "lock" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            {isLocked ? "Unlock workspace" : "Lock workspace"}
          </button>
          <button
            type="button"
            onClick={toggleActive}
            disabled={!!busy}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3.5 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF] disabled:opacity-60"
          >
            {busy === "active" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
            {isActive ? "Deactivate company" : "Activate company"}
          </button>
        </div>

        <div className="mt-3 text-[11px] text-gray-400">
          <p>Workspace: {isLocked ? "Locked" : "Unlocked"} · Company: {isActive ? "Active" : "Inactive"}</p>
          <p className="mt-1">Allowance is enforced by plan limits. To reduce usage, remove/deactivate users from the tenant.</p>
        </div>
      </div>
    </div>
  );
}
