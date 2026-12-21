"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  CheckCircle2,
  Copy,
  History,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { PageHeader, StatCard } from "@/components/ui";
import { useAppEvents, useRealtimeStatus } from "@/hooks/use-app-events";
import { cn } from "@/lib/utils";
import type {
  PlatformPermissionRisk,
  PlatformRbacSnapshot,
  PlatformRoleDTO,
  PlatformStaffMemberDTO,
} from "@/lib/platform-rbac";

type TabId = "roles" | "staff" | "audit" | "simulator";
type PermFilter = "all" | "granted" | "denied" | "critical";

const CORE_PERM_ID = "platform.overview.view";
const ROOT_LOCKED_IDS = new Set([
  "platform.overview.view",
  "platform.staff.manage",
  "platform.rbac.manage",
]);

function riskBadgeClass(risk: PlatformPermissionRisk) {
  if (risk === "critical") return "bg-rose-50 text-rose-700 ring-1 ring-rose-100";
  if (risk === "elevated") return "bg-amber-50 text-amber-700 ring-1 ring-amber-100";
  return "bg-gray-100 text-gray-600";
}

function actionBadgeClass(action: string) {
  const key = action.toUpperCase();
  if (key === "CREATE" || key === "REACTIVATE") return "bg-emerald-50 text-emerald-700";
  if (key === "DELETE" || key === "SUSPEND" || key === "ARCHIVE") {
    return "bg-rose-50 text-rose-700";
  }
  if (key === "SETTING") return "bg-amber-50 text-amber-700";
  return "bg-violet-50 text-violet-700";
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelativeTime(value: string) {
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (diffSec < 10) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return formatDateTime(value);
}

function staffInitials(name: string, email: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  if (parts.length === 1 && parts[0].length >= 2) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return email.slice(0, 2).toUpperCase();
}

function sameStringSet(a: string[], b: string[]) {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

function summarizeAuditMeta(meta: Record<string, unknown> | null): string {
  if (!meta) return "Policy updated";
  const bits: string[] = [];
  if (meta.kind === "staff_provisioned" && typeof meta.assignedRole === "string") {
    return `Provisioned account with role ${meta.assignedRole}`;
  }
  if (typeof meta.action === "string") {
    bits.push(`Status action: ${meta.action}`);
  }
  if (
    typeof meta.previousRole === "string" &&
    typeof meta.newRole === "string" &&
    meta.previousRole !== meta.newRole
  ) {
    bits.push(`Role: ${meta.previousRole} → ${meta.newRole}`);
  }
  if (typeof meta.addedCount === "number" && meta.addedCount > 0) {
    bits.push(`+${meta.addedCount} granted`);
  }
  if (typeof meta.removedCount === "number" && meta.removedCount > 0) {
    bits.push(`-${meta.removedCount} revoked`);
  }
  if (typeof meta.allowOverrides === "number" && typeof meta.denyOverrides === "number") {
    if (meta.allowOverrides > 0 || meta.denyOverrides > 0) {
      bits.push(`Overrides: +${meta.allowOverrides} / -${meta.denyOverrides}`);
    } else if (!bits.length) {
      bits.push("Cleared custom overrides");
    }
  }
  if (typeof meta.reassignedCount === "number" && meta.reassignedCount > 0) {
    bits.push(`Reassigned ${meta.reassignedCount} account(s)`);
  }
  if (typeof meta.permissionCount === "number") {
    bits.push(`${meta.permissionCount} permissions`);
  }
  if (typeof meta.effectivePermissions === "number" && bits.length === 0) {
    bits.push(`${meta.effectivePermissions} effective permissions`);
  }
  return bits.length > 0 ? bits.join(" · ") : "Updated RBAC configuration";
}

export function PlatformRbacModule({
  initialSnapshot,
  currentUserId,
  canManageRbac,
  canManageStaff,
}: {
  initialSnapshot: PlatformRbacSnapshot;
  currentUserId: string;
  canManageRbac: boolean;
  canManageStaff: boolean;
}) {
  const [snapshot, setSnapshot] = useState<PlatformRbacSnapshot>(initialSnapshot);
  const [tab, setTab] = useState<TabId>("roles");
  const [sseConnected, setSseConnected] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Role editor state
  const [selectedRoleId, setSelectedRoleId] = useState<string>(
    initialSnapshot.roles[0]?.id ?? ""
  );
  const [draftLabel, setDraftLabel] = useState(initialSnapshot.roles[0]?.label ?? "");
  const [draftDescription, setDraftDescription] = useState(
    initialSnapshot.roles[0]?.description ?? ""
  );
  const [draftActive, setDraftActive] = useState(
    initialSnapshot.roles[0]?.isActive ?? true
  );
  const [draftPermissions, setDraftPermissions] = useState<string[]>(
    initialSnapshot.roles[0]?.permissions ?? []
  );
  const [permSearch, setPermSearch] = useState("");
  const [permFilter, setPermFilter] = useState<PermFilter>("all");
  const [savingRole, setSavingRole] = useState(false);

  // Staff filter state
  const [staffSearch, setStaffSearch] = useState("");
  const [staffRoleFilter, setStaffRoleFilter] = useState("all");
  const [staffStatusFilter, setStaffStatusFilter] = useState("all");
  const [busyStaffId, setBusyStaffId] = useState<string | null>(null);

  // Audit filter state
  const [auditSearch, setAuditSearch] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState("all");

  // Simulator state
  const [simTarget, setSimTarget] = useState<string>(
    initialSnapshot.staff[0] ? `staff:${initialSnapshot.staff[0].id}` : ""
  );

  // Modals
  const [showCreateRole, setShowCreateRole] = useState(false);
  const [newRoleLabel, setNewRoleLabel] = useState("");
  const [newRoleKey, setNewRoleKey] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [newRoleCloneId, setNewRoleCloneId] = useState(
    initialSnapshot.roles[0]?.id ?? ""
  );
  const [creatingRole, setCreatingRole] = useState(false);

  const [roleToDelete, setRoleToDelete] = useState<PlatformRoleDTO | null>(null);
  const [reassignRoleId, setReassignRoleId] = useState("");
  const [deletingRole, setDeletingRole] = useState(false);

  const [showProvisionStaff, setShowProvisionStaff] = useState(false);
  const [staffFirstName, setStaffFirstName] = useState("");
  const [staffLastName, setStaffLastName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffPassword, setStaffPassword] = useState("");
  const [staffRoleId, setStaffRoleId] = useState(
    initialSnapshot.roles.find((r) => r.name === "support_lead" && r.isActive)?.id ??
      initialSnapshot.roles.find((r) => r.isActive && r.name !== "super_admin" && !r.permissions.includes("platform.staff.manage") && !r.permissions.includes("platform.rbac.manage"))?.id ??
      ""
  );
  const [provisioningStaff, setProvisioningStaff] = useState(false);

  const [overrideTarget, setOverrideTarget] = useState<PlatformStaffMemberDTO | null>(null);
  const [draftAllow, setDraftAllow] = useState<string[]>([]);
  const [draftDeny, setDraftDeny] = useState<string[]>([]);
  const [overrideSearch, setOverrideSearch] = useState("");
  const [savingOverrides, setSavingOverrides] = useState(false);

  const selectedRole = useMemo(
    () => snapshot.roles.find((r) => r.id === selectedRoleId) ?? snapshot.roles[0] ?? null,
    [snapshot.roles, selectedRoleId]
  );

  const isRoleDirty = useMemo(() => {
    if (!selectedRole) return false;
    return (
      draftLabel.trim() !== selectedRole.label ||
      (draftDescription.trim() || "") !== (selectedRole.description || "") ||
      draftActive !== selectedRole.isActive ||
      !sameStringSet(draftPermissions, selectedRole.permissions)
    );
  }, [selectedRole, draftLabel, draftDescription, draftActive, draftPermissions]);

  const dirtyRef = useRef(isRoleDirty);
  useEffect(() => {
    dirtyRef.current = isRoleDirty;
  }, [isRoleDirty]);

  const hydrateDraft = useCallback((role: PlatformRoleDTO | null) => {
    if (!role) return;
    setDraftLabel(role.label);
    setDraftDescription(role.description ?? "");
    setDraftActive(role.isActive);
    setDraftPermissions([...role.permissions]);
  }, []);

  const selectRole = useCallback(
    (role: PlatformRoleDTO) => {
      setSelectedRoleId(role.id);
      hydrateDraft(role);
    },
    [hydrateDraft]
  );

  const applySnapshot = useCallback(
    (next: PlatformRbacSnapshot, forceHydrate = false) => {
      setSnapshot(next);
      const stillExists = next.roles.find((r) => r.id === selectedRoleId);
      const targetRole = stillExists ?? next.roles[0] ?? null;
      if (targetRole && targetRole.id !== selectedRoleId) {
        setSelectedRoleId(targetRole.id);
        hydrateDraft(targetRole);
      } else if (targetRole && (forceHydrate || !dirtyRef.current)) {
        hydrateDraft(targetRole);
      }
      if (overrideTarget) {
        const refreshed = next.staff.find((s) => s.id === overrideTarget.id) ?? null;
        if (!refreshed) setOverrideTarget(null);
      }
    },
    [selectedRoleId, hydrateDraft, overrideTarget]
  );

  const refreshFromServer = useCallback(
    async (silent = true) => {
      if (!silent) setSyncing(true);
      try {
        const res = await fetch("/api/admin/rbac", { cache: "no-store" });
        if (!res.ok) {
          if (!silent) toast.error("Could not refresh RBAC data.");
          return;
        }
        const data = (await res.json()) as PlatformRbacSnapshot;
        applySnapshot(data, false);
        if (!silent) toast.success("Synced live RBAC state.");
      } catch {
        if (!silent) toast.error("Network error while refreshing RBAC data.");
      } finally {
        if (!silent) setSyncing(false);
      }
    },
    [applySnapshot]
  );

  useRealtimeStatus((connected) => setSseConnected(connected));
  useAppEvents({
    types: ["settings_updated", "audit_updated", "dashboard_updated"],
    onEvent: (type, data) => {
      if (
        type === "settings_updated" ||
        type === "audit_updated" ||
        (type === "dashboard_updated" && data?.source === "platform_rbac")
      ) {
        void refreshFromServer(true);
      }
    },
  });

  // Permission toggling for selected role
  function togglePermission(id: string) {
    if (!canManageRbac || !selectedRole) return;
    if (id === CORE_PERM_ID) return;
    if (selectedRole.isSystemRoot && ROOT_LOCKED_IDS.has(id)) return;
    setDraftPermissions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleGroupPermissions(groupIds: string[], enable: boolean) {
    if (!canManageRbac || !selectedRole) return;
    setDraftPermissions((prev) => {
      const next = new Set(prev);
      for (const id of groupIds) {
        if (enable) {
          next.add(id);
        } else if (
          id !== CORE_PERM_ID &&
          !(selectedRole.isSystemRoot && ROOT_LOCKED_IDS.has(id))
        ) {
          next.delete(id);
        }
      }
      return Array.from(next);
    });
  }

  async function saveSelectedRole() {
    if (!selectedRole || !canManageRbac) return;
    if (!draftLabel.trim()) {
      toast.error("Role label cannot be empty.");
      return;
    }
    setSavingRole(true);
    try {
      const res = await fetch(`/api/admin/rbac/roles/${selectedRole.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: draftLabel.trim(),
          description: draftDescription.trim(),
          isActive: draftActive,
          permissions: draftPermissions,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to save role.");
        return;
      }
      applySnapshot(json.snapshot, true);
      toast.success(`Saved "${draftLabel.trim()}" permissions.`);
    } catch {
      toast.error("Network error while saving role.");
    } finally {
      setSavingRole(false);
    }
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    if (!newRoleLabel.trim()) {
      toast.error("Enter a role display name.");
      return;
    }
    setCreatingRole(true);
    try {
      const res = await fetch("/api/admin/rbac", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newRoleLabel.trim(),
          name: newRoleKey.trim() || undefined,
          description: newRoleDesc.trim() || undefined,
          cloneFromRoleId: newRoleCloneId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not create role.");
        return;
      }
      setSnapshot(json.snapshot);
      setSelectedRoleId(json.roleId);
      const created = (json.snapshot as PlatformRbacSnapshot).roles.find(
        (r) => r.id === json.roleId
      );
      hydrateDraft(created ?? null);
      setShowCreateRole(false);
      setNewRoleLabel("");
      setNewRoleKey("");
      setNewRoleDesc("");
      setTab("roles");
      toast.success(`Created role "${created?.label ?? newRoleLabel.trim()}".`);
    } catch {
      toast.error("Network error while creating role.");
    } finally {
      setCreatingRole(false);
    }
  }

  function openDeleteRole(role: PlatformRoleDTO) {
    setRoleToDelete(role);
    const fallback = snapshot.roles.find((r) => r.id !== role.id && r.isActive);
    setReassignRoleId(fallback?.id ?? "");
  }

  async function confirmDeleteRole() {
    if (!roleToDelete) return;
    setDeletingRole(true);
    try {
      const res = await fetch(`/api/admin/rbac/roles/${roleToDelete.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reassignToRoleId:
            roleToDelete.memberCount > 0 ? reassignRoleId : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not delete role.");
        return;
      }
      applySnapshot(json.snapshot, true);
      toast.success(`Deleted role "${roleToDelete.label}".`);
      setRoleToDelete(null);
    } catch {
      toast.error("Network error while deleting role.");
    } finally {
      setDeletingRole(false);
    }
  }

  async function handleProvisionStaff(e: React.FormEvent) {
    e.preventDefault();
    setProvisioningStaff(true);
    try {
      const res = await fetch("/api/admin/rbac/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: staffFirstName.trim(),
          lastName: staffLastName.trim(),
          email: staffEmail.trim(),
          password: staffPassword,
          roleId: staffRoleId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to provision staff account.");
        return;
      }
      applySnapshot(json.snapshot, false);
      setShowProvisionStaff(false);
      setStaffFirstName("");
      setStaffLastName("");
      setStaffEmail("");
      setStaffPassword("");
      setTab("staff");
      toast.success("Platform staff account created.");
    } catch {
      toast.error("Network error while provisioning staff.");
    } finally {
      setProvisioningStaff(false);
    }
  }

  async function updateStaffRole(member: PlatformStaffMemberDTO, nextRoleId: string) {
    setBusyStaffId(member.id);
    try {
      const res = await fetch(`/api/admin/rbac/staff/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleId: nextRoleId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not reassign role.");
        return;
      }
      applySnapshot(json.snapshot, false);
      toast.success(`Updated role for ${member.name}.`);
    } catch {
      toast.error("Network error while updating role.");
    } finally {
      setBusyStaffId(null);
    }
  }

  async function runStaffLifecycle(
    member: PlatformStaffMemberDTO,
    action: "activate" | "deactivate" | "archive" | "restore"
  ) {
    setBusyStaffId(member.id);
    try {
      const res = await fetch(`/api/admin/rbac/staff/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || `Failed to ${action} account.`);
        return;
      }
      applySnapshot(json.snapshot, false);
      toast.success(`Account ${action}d for ${member.name}.`);
    } catch {
      toast.error("Network error while updating account.");
    } finally {
      setBusyStaffId(null);
    }
  }

  function openOverrides(member: PlatformStaffMemberDTO) {
    setOverrideTarget(member);
    setDraftAllow([...member.overrides.allow]);
    setDraftDeny([...member.overrides.deny]);
    setOverrideSearch("");
  }

  function setOverrideMode(permId: string, mode: "inherit" | "allow" | "deny") {
    if (permId === CORE_PERM_ID && mode === "deny") return;
    setDraftAllow((prev) => {
      const next = prev.filter((id) => id !== permId);
      return mode === "allow" ? [...next, permId] : next;
    });
    setDraftDeny((prev) => {
      const next = prev.filter((id) => id !== permId);
      return mode === "deny" ? [...next, permId] : next;
    });
  }

  async function saveOverrides() {
    if (!overrideTarget) return;
    setSavingOverrides(true);
    try {
      const res = await fetch(`/api/admin/rbac/staff/${overrideTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          overrides: { allow: draftAllow, deny: draftDeny },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to save permission overrides.");
        return;
      }
      applySnapshot(json.snapshot, false);
      toast.success(`Saved overrides for ${overrideTarget.name}.`);
      setOverrideTarget(null);
    } catch {
      toast.error("Network error while saving overrides.");
    } finally {
      setSavingOverrides(false);
    }
  }

  // Filtered groups for role matrix
  const filteredGroups = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    return snapshot.groups
      .map((group) => {
        const permissions = group.permissions.filter((perm) => {
          const isGranted = draftPermissions.includes(perm.id);
          if (permFilter === "granted" && !isGranted) return false;
          if (permFilter === "denied" && isGranted) return false;
          if (permFilter === "critical" && perm.risk !== "critical") return false;
          if (!q) return true;
          return (
            perm.label.toLowerCase().includes(q) ||
            perm.id.toLowerCase().includes(q) ||
            perm.description.toLowerCase().includes(q) ||
            group.title.toLowerCase().includes(q)
          );
        });
        return { ...group, permissions };
      })
      .filter((group) => group.permissions.length > 0);
  }, [snapshot.groups, permSearch, permFilter, draftPermissions]);

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return snapshot.staff.filter((member) => {
      if (staffRoleFilter !== "all" && member.roleId !== staffRoleFilter) return false;
      if (staffStatusFilter !== "all" && member.status !== staffStatusFilter) return false;
      if (!q) return true;
      return (
        member.name.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        member.roleLabel.toLowerCase().includes(q)
      );
    });
  }, [snapshot.staff, staffSearch, staffRoleFilter, staffStatusFilter]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return snapshot.auditLogs.filter((entry) => {
      if (auditActionFilter !== "all" && entry.action !== auditActionFilter) return false;
      if (!q) return true;
      return (
        entry.actorName.toLowerCase().includes(q) ||
        (entry.entityLabel ?? "").toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        summarizeAuditMeta(entry.meta).toLowerCase().includes(q)
      );
    });
  }, [snapshot.auditLogs, auditSearch, auditActionFilter]);

  const simulatorData = useMemo(() => {
    if (simTarget.startsWith("staff:")) {
      const id = simTarget.slice(6);
      const member = snapshot.staff.find((s) => s.id === id);
      if (!member) return null;
      return {
        label: member.name,
        subtitle: `${member.email} · ${member.roleLabel}`,
        granted: new Set(member.effectivePermissions),
        overrides: member.overrides,
      };
    }
    if (simTarget.startsWith("role:")) {
      const id = simTarget.slice(5);
      const role = snapshot.roles.find((r) => r.id === id);
      if (!role) return null;
      return {
        label: role.label,
        subtitle: `${role.isActive ? "Active" : "Inactive"} role · ${role.memberCount} assigned`,
        granted: new Set(role.isActive ? role.permissions : [CORE_PERM_ID]),
        overrides: { allow: [] as string[], deny: [] as string[] },
      };
    }
    return null;
  }, [simTarget, snapshot.staff, snapshot.roles]);

  const overrideBaseSet = useMemo(() => {
    if (!overrideTarget) return new Set<string>();
    const role = snapshot.roles.find((r) => r.id === overrideTarget.roleId);
    if (!role) return new Set<string>([CORE_PERM_ID]);
    return new Set(role.isActive ? role.permissions : [CORE_PERM_ID]);
  }, [overrideTarget, snapshot.roles]);

  const allPermIds = useMemo(
    () => snapshot.groups.flatMap((g) => g.permissions.map((p) => p.id)),
    [snapshot.groups]
  );

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title="Super RBAC & permissions"
        description="Granular platform roles, staff access assignments, per-account overrides, and real-time enforcement."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold",
                sseConnected
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              )}
              title={`Last synced ${formatDateTime(snapshot.syncedAt)}`}
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  sseConnected ? "animate-pulse bg-emerald-500" : "bg-amber-500"
                )}
              />
              {sseConnected ? "LIVE" : "RECONNECTING"} · {formatRelativeTime(snapshot.syncedAt)}
            </span>
            <button
              type="button"
              onClick={() => void refreshFromServer(false)}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-2 text-[12px] font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-60"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", syncing && "animate-spin")} />
              Sync
            </button>
            {canManageStaff && (
              <button
                type="button"
                onClick={() => setShowProvisionStaff(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 text-[12px] font-semibold text-violet-700 transition hover:bg-violet-100"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add Staff
              </button>
            )}
            {canManageRbac && (
              <button
                type="button"
                onClick={() => {
                  setNewRoleCloneId(selectedRole?.id ?? snapshot.roles[0]?.id ?? "");
                  setShowCreateRole(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#8B5CF6] px-4 py-2 text-[12px] font-semibold text-white shadow-[0_8px_20px_-10px_rgba(124,58,237,0.75)] transition hover:brightness-105"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                New Role
              </button>
            )}
          </div>
        }
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Platform roles"
          value={snapshot.stats.totalRoles}
          trend={`${snapshot.stats.customRoles} custom · ${snapshot.stats.totalRoles - snapshot.stats.customRoles} built-in`}
          icon={ShieldCheck}
        />
        <StatCard
          label="Staff accounts"
          value={snapshot.stats.staffCount}
          trend={`${snapshot.stats.activeStaffCount} active · ${snapshot.stats.rootAdminCount} root`}
          icon={Users}
        />
        <StatCard
          label="Permission keys"
          value={snapshot.stats.totalPermissions}
          trend={`Across ${snapshot.groups.length} platform domains`}
          icon={KeyRound}
        />
        <StatCard
          label="Custom overrides"
          value={snapshot.stats.overrideCount}
          trend="Accounts with allow/deny rules"
          icon={SlidersHorizontal}
        />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-100 bg-white p-1.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        {[
          { id: "roles" as const, label: "Roles & Matrix", icon: ShieldCheck },
          { id: "staff" as const, label: `Staff Access (${snapshot.stats.staffCount})`, icon: Users },
          { id: "audit" as const, label: `Access Audit (${snapshot.auditLogs.length})`, icon: History },
          { id: "simulator" as const, label: "Effective Access", icon: ShieldAlert },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[12.5px] font-semibold transition",
                active
                  ? "bg-[#14131F] text-white shadow-sm"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ROLES & MATRIX */}
      {tab === "roles" && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Role list */}
          <aside className="space-y-2 xl:col-span-4">
            <div className="rounded-2xl border border-gray-100 bg-white p-3 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
              <div className="mb-2 flex items-center justify-between px-2 pt-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-400">
                  Defined Roles
                </p>
                <span className="text-[11px] font-medium text-gray-500">
                  {snapshot.roles.length} total
                </span>
              </div>
              <div className="space-y-1.5">
                {snapshot.roles.map((role) => {
                  const selected = selectedRole?.id === role.id;
                  const pct = Math.round(
                    (role.permissions.length / Math.max(1, snapshot.stats.totalPermissions)) * 100
                  );
                  return (
                    <button
                      key={role.id}
                      type="button"
                      onClick={() => {
                        if (isRoleDirty && role.id !== selectedRole?.id) {
                          const ok = window.confirm(
                            "Discard unsaved permission changes for the current role?"
                          );
                          if (!ok) return;
                        }
                        selectRole(role);
                      }}
                      className={cn(
                        "w-full rounded-xl border p-3.5 text-left transition",
                        selected
                          ? "border-[#7C3AED] bg-violet-50/70 shadow-sm"
                          : "border-transparent bg-gray-50/60 hover:border-gray-200 hover:bg-gray-50"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-[13px] font-semibold text-gray-900">
                              {role.label}
                            </p>
                            <span
                              className={cn(
                                "rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide",
                                role.isSystemRoot
                                  ? "bg-[#14131F] text-white"
                                  : role.isCustom
                                    ? "bg-violet-100 text-violet-700"
                                    : "bg-gray-200 text-gray-600"
                              )}
                            >
                              {role.isSystemRoot ? "Root" : role.isCustom ? "Custom" : "Built-in"}
                            </span>
                            {!role.isActive && (
                              <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-rose-700">
                                Inactive
                              </span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-gray-500">
                            {role.description || role.name}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10.5px] font-semibold text-gray-600 ring-1 ring-gray-100">
                          {role.memberCount} {role.memberCount === 1 ? "user" : "users"}
                        </span>
                      </div>
                      <div className="mt-3">
                        <div className="mb-1 flex items-center justify-between text-[10.5px] text-gray-500">
                          <span>
                            {role.permissions.length} / {snapshot.stats.totalPermissions} keys
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-gray-200/80">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#A78BFA]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Role editor & permission matrix */}
          <section className="space-y-4 xl:col-span-8">
            {selectedRole ? (
              <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                {/* Role header editor */}
                <div className="border-b border-gray-100 p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={draftLabel}
                          onChange={(e) => setDraftLabel(e.target.value)}
                          disabled={!canManageRbac}
                          aria-label="Role name"
                          className="min-w-[200px] rounded-xl border border-transparent bg-transparent px-1 py-0.5 text-[17px] font-bold text-gray-900 outline-none transition hover:border-gray-200 focus:border-[#7C3AED] focus:bg-white disabled:cursor-default"
                        />
                        <code className="rounded-lg bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                          {selectedRole.name}
                        </code>
                        {selectedRole.isSystemRoot && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-amber-800">
                            <Lock className="h-3 w-3" />
                            Protected root role
                          </span>
                        )}
                      </div>
                      <input
                        value={draftDescription}
                        onChange={(e) => setDraftDescription(e.target.value)}
                        disabled={!canManageRbac}
                        placeholder="Describe what this platform role should be responsible for..."
                        className="w-full rounded-xl border border-gray-200/80 bg-gray-50/70 px-3 py-2 text-[12.5px] text-gray-700 outline-none ring-[#7C3AED]/25 transition placeholder:text-gray-400 focus:border-[#7C3AED] focus:bg-white focus:ring-2 disabled:cursor-default"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!selectedRole.isSystemRoot && canManageRbac && (
                        <button
                          type="button"
                          onClick={() => setDraftActive((v) => !v)}
                          className={cn(
                            "rounded-xl px-3 py-2 text-[12px] font-semibold transition",
                            draftActive
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                          )}
                        >
                          {draftActive ? "Active" : "Inactive"}
                        </button>
                      )}
                      {canManageRbac && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewRoleLabel(`${selectedRole.label} Copy`);
                            setNewRoleKey("");
                            setNewRoleDesc(selectedRole.description ?? "");
                            setNewRoleCloneId(selectedRole.id);
                            setShowCreateRole(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:bg-gray-50"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Clone
                        </button>
                      )}
                      {selectedRole.isCustom && canManageRbac && (
                        <button
                          type="button"
                          onClick={() => openDeleteRole(selectedRole)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Filter toolbar */}
                  <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1 max-w-md">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                      <input
                        value={permSearch}
                        onChange={(e) => setPermSearch(e.target.value)}
                        placeholder="Search permissions or keys..."
                        className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-9 pr-3 text-[12.5px] outline-none ring-[#7C3AED]/25 focus:border-[#7C3AED] focus:bg-white focus:ring-2"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(["all", "granted", "denied", "critical"] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setPermFilter(f)}
                          className={cn(
                            "rounded-lg px-2.5 py-1.5 text-[11px] font-semibold capitalize transition",
                            permFilter === f
                              ? "bg-[#7C3AED] text-white"
                              : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                          )}
                        >
                          {f}
                        </button>
                      ))}
                      {canManageRbac && (
                        <>
                          <button
                            type="button"
                            onClick={() => toggleGroupPermissions(allPermIds, true)}
                            className="ml-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            Grant all
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleGroupPermissions(allPermIds, false)}
                            className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-[11px] font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            Clear
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Permission groups */}
                <div className="divide-y divide-gray-100">
                  {filteredGroups.map((group) => {
                    const groupIds = group.permissions.map((p) => p.id);
                    const grantedInGroup = groupIds.filter((id) =>
                      draftPermissions.includes(id)
                    ).length;
                    return (
                      <div key={group.id} className="p-5">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-[13.5px] font-bold text-gray-900">
                                {group.title}
                              </h3>
                              <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10.5px] font-semibold text-violet-700">
                                {grantedInGroup} / {group.permissions.length}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11.5px] text-gray-500">
                              {group.description}
                            </p>
                          </div>
                          {canManageRbac && (
                            <div className="flex items-center gap-2 text-[11px] font-semibold">
                              <button
                                type="button"
                                onClick={() => toggleGroupPermissions(groupIds, true)}
                                className="text-violet-700 hover:underline"
                              >
                                Select all
                              </button>
                              <span className="text-gray-300">·</span>
                              <button
                                type="button"
                                onClick={() => toggleGroupPermissions(groupIds, false)}
                                className="text-gray-500 hover:underline"
                              >
                                Clear
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                          {group.permissions.map((perm) => {
                            const checked = draftPermissions.includes(perm.id);
                            const isLocked =
                              perm.id === CORE_PERM_ID ||
                              (selectedRole.isSystemRoot && ROOT_LOCKED_IDS.has(perm.id));
                            return (
                              <button
                                key={perm.id}
                                type="button"
                                disabled={!canManageRbac || isLocked}
                                onClick={() => togglePermission(perm.id)}
                                className={cn(
                                  "flex items-start gap-3 rounded-xl border p-3 text-left transition",
                                  checked
                                    ? "border-violet-200 bg-violet-50/45"
                                    : "border-gray-100 bg-white hover:border-gray-200 hover:bg-gray-50/70",
                                  (!canManageRbac || isLocked) && "cursor-default"
                                )}
                              >
                                <span
                                  className={cn(
                                    "mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors",
                                    checked ? "bg-[#7C3AED]" : "bg-gray-200",
                                    isLocked && "opacity-75"
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
                                      checked ? "translate-x-4" : "translate-x-0"
                                    )}
                                  />
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="text-[12.5px] font-semibold text-gray-900">
                                      {perm.label}
                                    </p>
                                    <span
                                      className={cn(
                                        "rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide",
                                        riskBadgeClass(perm.risk)
                                      )}
                                    >
                                      {perm.risk}
                                    </span>
                                    {isLocked && (
                                      <Lock className="h-3 w-3 text-gray-400" />
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[11px] leading-snug text-gray-500">
                                    {perm.description}
                                  </p>
                                  <code className="mt-1 inline-block text-[10px] text-gray-400">
                                    {perm.id}
                                  </code>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  {filteredGroups.length === 0 && (
                    <p className="p-10 text-center text-sm text-gray-400">
                      No permissions match your current filter.
                    </p>
                  )}
                </div>

                {/* Sticky save bar */}
                {canManageRbac && isRoleDirty && (
                  <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-violet-200 bg-[#14131F] px-5 py-3.5 text-white">
                    <div className="flex items-center gap-2 text-[12.5px]">
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      <span>
                        Unsaved changes for <strong>{draftLabel || selectedRole.label}</strong> (
                        {draftPermissions.length} / {snapshot.stats.totalPermissions} permissions)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => hydrateDraft(selectedRole)}
                        disabled={savingRole}
                        className="rounded-xl bg-white/10 px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-white/20"
                      >
                        Discard
                      </button>
                      <button
                        type="button"
                        onClick={() => void saveSelectedRole()}
                        disabled={savingRole}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-[12px] font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingRole ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </section>
        </div>
      )}

      {/* TAB 2: STAFF ACCESS */}
      {tab === "staff" && (
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-[14px] font-bold text-gray-900">
                Internal platform staff assignments
              </h2>
              <p className="mt-0.5 text-[12px] text-gray-500">
                Assign roles or layer per-account allow/deny overrides. Enforced live across sessions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <input
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  placeholder="Search staff..."
                  className="rounded-xl border border-gray-200 bg-gray-50 py-2 pl-8 pr-3 text-[12px] outline-none focus:border-[#7C3AED] focus:bg-white"
                />
              </div>
              <select
                value={staffRoleFilter}
                onChange={(e) => setStaffRoleFilter(e.target.value)}
                className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-[12px] font-medium text-gray-700 outline-none focus:border-[#7C3AED]"
              >
                <option value="all">All roles</option>
                {snapshot.roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
              <select
                value={staffStatusFilter}
                onChange={(e) => setStaffStatusFilter(e.target.value)}
                className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-[12px] font-medium text-gray-700 outline-none focus:border-[#7C3AED]"
              >
                <option value="all">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left">
              <thead>
                <tr className="border-b border-gray-100 text-[11px] uppercase tracking-wide text-gray-400">
                  <th className="px-5 py-3 font-semibold">Administrator</th>
                  <th className="px-5 py-3 font-semibold">Assigned Role</th>
                  <th className="px-5 py-3 font-semibold">Effective Access</th>
                  <th className="px-5 py-3 font-semibold">Overrides</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredStaff.map((member) => {
                  const isSelf = member.id === currentUserId;
                  const busy = busyStaffId === member.id;
                  return (
                    <tr key={member.id} className="hover:bg-violet-50/25">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {member.avatar ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={member.avatar}
                              alt={member.name}
                              className="h-9 w-9 rounded-full object-cover ring-1 ring-gray-100"
                            />
                          ) : (
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-700">
                              {staffInitials(member.name, member.email)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-[13px] font-semibold text-gray-900">
                                {member.name}
                              </p>
                              {isSelf && (
                                <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-gray-600">
                                  You
                                </span>
                              )}
                              {member.isRootAccess && (
                                <span className="rounded-full bg-[#14131F] px-1.5 py-0.5 text-[9.5px] font-semibold text-white">
                                  Root
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11.5px] text-gray-500">{member.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        {canManageRbac && !member.isRootAccess ? (
                          <select
                            value={member.roleId ?? ""}
                            disabled={busy}
                            onChange={(e) => void updateStaffRole(member, e.target.value)}
                            className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-gray-800 outline-none focus:border-[#7C3AED] disabled:opacity-50"
                          >
                            {snapshot.roles.filter((role) => role.name !== "super_admin" && !role.permissions.includes("platform.staff.manage") && !role.permissions.includes("platform.rbac.manage")).map((role) => (
                              <option
                                key={role.id}
                                value={role.id}
                                disabled={!role.isActive && role.id !== member.roleId}
                              >
                                {role.label}
                                {!role.isActive ? " (inactive)" : ""}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[12.5px] font-semibold text-gray-800">
                            {member.roleLabel}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[12.5px] font-semibold text-gray-900">
                            {member.effectivePermissions.length}
                          </span>
                          <span className="text-[11px] text-gray-400">
                            / {snapshot.stats.totalPermissions}
                          </span>
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-100">
                            <div
                              className="h-full rounded-full bg-[#7C3AED]"
                              style={{
                                width: `${Math.round(
                                  (member.effectivePermissions.length /
                                    Math.max(1, snapshot.stats.totalPermissions)) *
                                    100
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        {member.overrides.allow.length > 0 || member.overrides.deny.length > 0 ? (
                          <div className="flex items-center gap-1.5">
                            {member.overrides.allow.length > 0 && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                                +{member.overrides.allow.length} allow
                              </span>
                            )}
                            {member.overrides.deny.length > 0 && (
                              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700">
                                -{member.overrides.deny.length} deny
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11.5px] text-gray-400">Role default</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold",
                            member.status === "ACTIVE"
                              ? "bg-emerald-50 text-emerald-700"
                              : member.status === "ARCHIVED"
                                ? "bg-gray-100 text-gray-600"
                                : "bg-amber-50 text-amber-700"
                          )}
                        >
                          {member.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          {canManageRbac && !member.isRootAccess && (
                            <button
                              type="button"
                              onClick={() => openOverrides(member)}
                              disabled={busy}
                              className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-100"
                            >
                              Overrides
                            </button>
                          )}
                          {canManageStaff && !member.isRootAccess && !isSelf && member.status === "ACTIVE" && (
                            <button
                              type="button"
                              onClick={() => void runStaffLifecycle(member, "deactivate")}
                              disabled={busy}
                              className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-100"
                            >
                              Disable
                            </button>
                          )}
                          {canManageStaff && !member.isRootAccess && !isSelf && member.status === "INACTIVE" && (
                            <button
                              type="button"
                              onClick={() => void runStaffLifecycle(member, "activate")}
                              disabled={busy}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              Enable
                            </button>
                          )}
                          {canManageStaff && !member.isRootAccess && !isSelf && member.status === "ARCHIVED" && (
                            <button
                              type="button"
                              onClick={() => void runStaffLifecycle(member, "restore")}
                              disabled={busy}
                              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              Restore
                            </button>
                          )}
                          <Link
                            href={`/admin/users/${member.id}`}
                            className="text-[11.5px] font-semibold text-gray-500 hover:text-violet-700"
                          >
                            Open
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredStaff.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-sm text-gray-400">
                      No staff accounts match your filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: AUDIT LOG */}
      {tab === "audit" && (
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[14px] font-bold text-gray-900">RBAC policy audit trail</h2>
              <p className="mt-0.5 text-[12px] text-gray-500">
                Live stream of every role edit, assignment, override, and staff provisioning event.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter audit trail..."
                  className="rounded-xl border border-gray-200 bg-gray-50 py-2 pl-8 pr-3 text-[12px] outline-none focus:border-[#7C3AED] focus:bg-white"
                />
              </div>
              <select
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-[12px] font-medium text-gray-700 outline-none focus:border-[#7C3AED]"
              >
                <option value="all">All actions</option>
                <option value="CREATE">Create</option>
                <option value="UPDATE">Update</option>
                <option value="SETTING">Override</option>
                <option value="DELETE">Delete</option>
                <option value="SUSPEND">Suspend</option>
                <option value="REACTIVATE">Reactivate</option>
                <option value="ARCHIVE">Archive</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-gray-50">
            {filteredAudit.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-2 px-5 py-3.5 hover:bg-gray-50/60 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        actionBadgeClass(entry.action)
                      )}
                    >
                      {entry.action}
                    </span>
                    <span className="truncate text-[13px] font-semibold text-gray-900">
                      {entry.entityLabel || "Platform RBAC"}
                    </span>
                    <span className="text-[11.5px] text-gray-500">
                      by {entry.actorName}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-gray-500">
                    {summarizeAuditMeta(entry.meta)}
                  </p>
                </div>
                <span className="shrink-0 text-[11.5px] text-gray-400">
                  {formatDateTime(entry.createdAt)}
                </span>
              </div>
            ))}
            {filteredAudit.length === 0 && (
              <div className="px-5 py-12 text-center">
                <History className="mx-auto mb-2 h-6 w-6 text-gray-300" />
                <p className="text-sm font-medium text-gray-500">No RBAC events recorded yet.</p>
                <p className="mt-1 text-xs text-gray-400">
                  Any role change, assignment, or override will appear here in real time.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: EFFECTIVE ACCESS SIMULATOR */}
      {tab === "simulator" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[14px] font-bold text-gray-900">
                Effective Access Simulator
              </h2>
              <p className="mt-0.5 text-[12px] text-gray-500">
                Inspect the exact resolved permission set for any platform staff member or role.
              </p>
            </div>
            <select
              value={simTarget}
              onChange={(e) => setSimTarget(e.target.value)}
              className="min-w-[260px] rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-[12.5px] font-semibold text-gray-800 outline-none focus:border-[#7C3AED]"
            >
              <optgroup label="Platform Staff Accounts">
                {snapshot.staff.map((m) => (
                  <option key={m.id} value={`staff:${m.id}`}>
                    {m.name} ({m.roleLabel})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Role Definitions">
                {snapshot.roles.map((r) => (
                  <option key={r.id} value={`role:${r.id}`}>
                    Role: {r.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {simulatorData && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    <h3 className="text-[13.5px] font-bold text-gray-900">
                      Granted ({simulatorData.granted.size})
                    </h3>
                  </div>
                  <span className="text-[11px] text-gray-500">{simulatorData.label}</span>
                </div>
                <div className="space-y-3">
                  {snapshot.groups.map((g) => {
                    const items = g.permissions.filter((p) => simulatorData.granted.has(p.id));
                    if (items.length === 0) return null;
                    return (
                      <div key={g.id}>
                        <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-gray-400">
                          {g.title}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {items.map((p) => (
                            <span
                              key={p.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800"
                              title={p.id}
                            >
                              {p.label}
                              {simulatorData.overrides.allow.includes(p.id) && (
                                <span className="rounded bg-emerald-200/70 px-1 text-[9px] font-bold">
                                  +override
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-rose-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <XCircle className="h-4 w-4 text-rose-500" />
                    <h3 className="text-[13.5px] font-bold text-gray-900">
                      Blocked ({snapshot.stats.totalPermissions - simulatorData.granted.size})
                    </h3>
                  </div>
                  <span className="text-[11px] text-gray-500">{simulatorData.subtitle}</span>
                </div>
                <div className="space-y-3">
                  {snapshot.groups.map((g) => {
                    const items = g.permissions.filter((p) => !simulatorData.granted.has(p.id));
                    if (items.length === 0) return null;
                    return (
                      <div key={g.id}>
                        <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-gray-400">
                          {g.title}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {items.map((p) => (
                            <span
                              key={p.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-800"
                              title={p.id}
                            >
                              {p.label}
                              {simulatorData.overrides.deny.includes(p.id) && (
                                <span className="rounded bg-rose-200/80 px-1 text-[9px] font-bold">
                                  -deny
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  {snapshot.stats.totalPermissions === simulatorData.granted.size && (
                    <p className="py-8 text-center text-sm text-gray-400">
                      Full unrestricted platform access — no blocked capabilities.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Security Guardrail Footer */}
      <div className="flex flex-wrap items-start gap-2.5 rounded-2xl border border-violet-100 bg-violet-50/60 px-4 py-3 text-[12.5px] leading-relaxed text-violet-950">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
        <span>
          <strong>Guardrails enforced server-side:</strong> The built-in{" "}
          <code className="rounded bg-white/80 px-1 py-0.5 text-[11px]">super_admin</code> role
          cannot be deleted or deactivated, at least one active root administrator must remain
          enabled, and every permission change propagates immediately via live SSE and is written
          to the platform audit trail.
        </span>
      </div>

      {/* MODAL: Create Role */}
      {showCreateRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreateRole}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-bold text-gray-900">Create platform role</h3>
                <p className="mt-0.5 text-[12px] text-gray-500">
                  Define a new internal role with custom module and action permissions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateRole(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 space-y-3.5">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-700">
                  Role name
                </label>
                <input
                  required
                  value={newRoleLabel}
                  onChange={(e) => setNewRoleLabel(e.target.value)}
                  placeholder="e.g. Regional Ops Manager"
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 text-[13px] outline-none focus:border-[#7C3AED]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-700">
                  Role key <span className="font-normal text-gray-400">(optional)</span>
                </label>
                <input
                  value={newRoleKey}
                  onChange={(e) => setNewRoleKey(e.target.value)}
                  placeholder="auto-generated from name"
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 font-mono text-[12.5px] outline-none focus:border-[#7C3AED]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-700">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="Short summary of what this role manages..."
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 text-[13px] outline-none focus:border-[#7C3AED]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-700">
                  Start with permissions from
                </label>
                <select
                  value={newRoleCloneId}
                  onChange={(e) => setNewRoleCloneId(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-[13px] outline-none focus:border-[#7C3AED]"
                >
                  <option value="">Core overview only</option>
                  {snapshot.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} ({r.permissions.length} permissions)
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateRole(false)}
                className="rounded-xl border border-gray-200 px-4 py-2 text-[12.5px] font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingRole}
                className="rounded-xl bg-[#7C3AED] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {creatingRole ? "Creating..." : "Create Role"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Delete Custom Role */}
      {roleToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-[16px] font-bold text-gray-900">
              Delete &ldquo;{roleToDelete.label}&rdquo;?
            </h3>
            <p className="mt-1.5 text-[12.5px] text-gray-600">
              {roleToDelete.memberCount > 0
                ? `${roleToDelete.memberCount} staff account(s) currently hold this role. Select a replacement role to reassign them atomically.`
                : "No staff accounts are assigned to this role. This action cannot be undone."}
            </p>
            {roleToDelete.memberCount > 0 && (
              <div className="mt-4">
                <label className="mb-1 block text-[12px] font-semibold text-gray-700">
                  Reassign members to
                </label>
                <select
                  value={reassignRoleId}
                  onChange={(e) => setReassignRoleId(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-[13px] outline-none focus:border-[#7C3AED]"
                >
                  {snapshot.roles
                    .filter((r) => r.id !== roleToDelete.id && r.isActive)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                </select>
              </div>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRoleToDelete(null)}
                className="rounded-xl border border-gray-200 px-4 py-2 text-[12.5px] font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  deletingRole || (roleToDelete.memberCount > 0 && !reassignRoleId)
                }
                onClick={() => void confirmDeleteRole()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingRole ? "Deleting..." : "Delete Role"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Provision Platform Staff */}
      {showProvisionStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleProvisionStaff}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-bold text-gray-900">
                  Provision platform staff
                </h3>
                <p className="mt-0.5 text-[12px] text-gray-500">
                  Create a new internal platform administrator scoped to the selected RBAC role.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowProvisionStaff(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-gray-700">
                    First name
                  </label>
                  <input
                    required
                    value={staffFirstName}
                    onChange={(e) => setStaffFirstName(e.target.value)}
                    placeholder="Ada"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-[13px] outline-none focus:border-[#7C3AED]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-gray-700">
                    Last name
                  </label>
                  <input
                    value={staffLastName}
                    onChange={(e) => setStaffLastName(e.target.value)}
                    placeholder="Okafor"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-[13px] outline-none focus:border-[#7C3AED]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-700">
                  Work email
                </label>
                <input
                  required
                  type="email"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="ada@yourplatform.com"
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 text-[13px] outline-none focus:border-[#7C3AED]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-700">
                  Temporary password
                </label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl border border-gray-200 px-3 py-2 text-[13px] outline-none focus:border-[#7C3AED]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-gray-700">
                  Initial platform role
                </label>
                <select
                  value={staffRoleId}
                  onChange={(e) => setStaffRoleId(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-[13px] outline-none focus:border-[#7C3AED]"
                >
                  {snapshot.roles
                    .filter((r) => r.isActive && r.name !== "super_admin" && !r.permissions.includes("platform.staff.manage") && !r.permissions.includes("platform.rbac.manage"))
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} ({r.permissions.length} permissions)
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowProvisionStaff(false)}
                className="rounded-xl border border-gray-200 px-4 py-2 text-[12.5px] font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={provisioningStaff}
                className="rounded-xl bg-[#7C3AED] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {provisioningStaff ? "Creating..." : "Create Account"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Per-Account Permission Overrides */}
      {overrideTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
          <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-5">
              <div>
                <h3 className="text-[16px] font-bold text-gray-900">
                  Permission overrides · {overrideTarget.name}
                </h3>
                <p className="mt-0.5 text-[12px] text-gray-500">
                  Base role: <strong>{overrideTarget.roleLabel}</strong>. Overrides layer on top
                  without modifying the shared role.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOverrideTarget(null)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="border-b border-gray-100 px-5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                  <input
                    value={overrideSearch}
                    onChange={(e) => setOverrideSearch(e.target.value)}
                    placeholder="Filter permissions..."
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 py-1.5 pl-8 pr-3 text-[12px] outline-none focus:border-[#7C3AED] focus:bg-white"
                  />
                </div>
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
                    +{draftAllow.length} allow
                  </span>
                  <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-700">
                    -{draftDeny.length} deny
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftAllow([]);
                      setDraftDeny([]);
                    }}
                    className="text-gray-500 hover:text-gray-800 hover:underline"
                  >
                    Reset all
                  </button>
                </div>
              </div>
            </div>
            <div className="flex-1 divide-y divide-gray-100 overflow-y-auto px-5">
              {snapshot.groups.map((group) => {
                const q = overrideSearch.trim().toLowerCase();
                const items = group.permissions.filter(
                  (p) =>
                    !q ||
                    p.label.toLowerCase().includes(q) ||
                    p.id.toLowerCase().includes(q)
                );
                if (items.length === 0) return null;
                return (
                  <div key={group.id} className="py-4">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-gray-400">
                      {group.title}
                    </p>
                    <div className="space-y-1.5">
                      {items.map((perm) => {
                        const mode: "inherit" | "allow" | "deny" = draftDeny.includes(perm.id)
                          ? "deny"
                          : draftAllow.includes(perm.id)
                            ? "allow"
                            : "inherit";
                        const baseAllowed = overrideBaseSet.has(perm.id);
                        const isCore = perm.id === CORE_PERM_ID;
                        return (
                          <div
                            key={perm.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-100 bg-gray-50/50 px-3 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[12.5px] font-semibold text-gray-900">
                                {perm.label}
                              </p>
                              <p className="text-[10.5px] text-gray-500">
                                Role default:{" "}
                                <span
                                  className={
                                    baseAllowed ? "text-emerald-600 font-semibold" : "text-gray-500"
                                  }
                                >
                                  {baseAllowed ? "Granted" : "Blocked"}
                                </span>
                              </p>
                            </div>
                            <div className="inline-flex rounded-lg bg-white p-0.5 ring-1 ring-gray-200">
                              {(["inherit", "allow", "deny"] as const).map((option) => (
                                <button
                                  key={option}
                                  type="button"
                                  disabled={isCore && option === "deny"}
                                  onClick={() => setOverrideMode(perm.id, option)}
                                  className={cn(
                                    "rounded-md px-2.5 py-1 text-[10.5px] font-semibold capitalize transition",
                                    mode === option
                                      ? option === "allow"
                                        ? "bg-emerald-600 text-white"
                                        : option === "deny"
                                          ? "bg-rose-600 text-white"
                                          : "bg-[#14131F] text-white"
                                      : "text-gray-600 hover:bg-gray-100",
                                    isCore && option === "deny" && "opacity-40 cursor-not-allowed"
                                  )}
                                >
                                  {option}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-gray-100 p-4">
              <button
                type="button"
                onClick={() => setOverrideTarget(null)}
                className="rounded-xl border border-gray-200 px-4 py-2 text-[12.5px] font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingOverrides}
                onClick={() => void saveOverrides()}
                className="rounded-xl bg-[#7C3AED] px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {savingOverrides ? "Saving..." : "Save Overrides"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
