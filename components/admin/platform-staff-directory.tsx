"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, MoreHorizontal, Pencil, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import type { PlatformRoleDTO, PlatformStaffMemberDTO } from "@/lib/platform-rbac";
import { notify, readApiError } from "@/lib/toast";

type Staff = PlatformStaffMemberDTO;
type Role = PlatformRoleDTO;
type Draft = { firstName: string; lastName: string; email: string; password: string; roleId: string };

export function PlatformStaffDirectory({ staff, roles, canManage, currentUserId }: {
  staff: Staff[]; roles: Role[]; canManage: boolean; currentUserId: string;
}) {
  const router = useRouter();
  const defaultRole = roles.find((role) => role.name === "support_lead")?.id ?? roles[0]?.id ?? "";
  const [editing, setEditing] = useState<Staff | "new" | null>(null);
  const [deleting, setDeleting] = useState<Staff | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft>({ firstName: "", lastName: "", email: "", password: "", roleId: defaultRole });

  function openEditor(member: Staff | "new") {
    const parts = member === "new" ? [] : member.name.trim().split(/\s+/);
    setDraft({ firstName: parts[0] ?? "", lastName: parts.slice(1).join(" "), email: member === "new" ? "" : member.email, password: "", roleId: member !== "new" && roles.some((r) => r.id === member.roleId) ? member.roleId! : defaultRole });
    setEditing(member);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const res = await fetch(editing === "new" ? "/api/admin/rbac/staff" : `/api/admin/rbac/staff/${editing.id}`, {
        method: editing === "new" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!res.ok) { notify.error(await readApiError(res)); return; }
      notify.success(editing === "new" ? "Platform staff added." : "Staff account updated.");
      setEditing(null);
      router.refresh();
    } catch { notify.error("Could not save the staff account."); }
    finally { setBusy(false); }
  }

  async function lifecycle(member: Staff, action: "archive" | "activate" | "deactivate" | "restore") {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/rbac/staff/${member.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }),
      });
      if (!res.ok) { notify.error(await readApiError(res)); return; }
      notify.success(action === "archive" ? "Staff account archived." : "Staff account updated.");
      setDeleting(null);
      router.refresh();
    } catch { notify.error("Could not update the staff account."); }
    finally { setBusy(false); }
  }

  async function deleteAccount(member: Staff) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/rbac/staff/${member.id}`, { method: "DELETE" });
      if (!res.ok) { notify.error(await readApiError(res)); return; }
      notify.success("Staff account permanently deleted.");
      setDeleting(null);
      router.refresh();
    } catch { notify.error("Could not delete the staff account."); }
    finally { setBusy(false); }
  }

  const active = staff.filter((member) => member.status === "ACTIVE").length;
  return <>
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-2xl font-bold text-gray-900">Platform staff</h1><p className="mt-1 text-sm text-gray-500">Manage internal staff accounts and their access to the platform.</p></div>
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/users" className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"><Users className="h-4 w-4" /> User directory</Link>
        {canManage && <button type="button" onClick={() => openEditor("new")} disabled={!roles.length} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"><UserPlus className="h-4 w-4" /> Add staff</button>}
      </div>
    </header>
    <div className="grid gap-3 sm:grid-cols-3">
      {[{ label: "Staff accounts", value: staff.length, icon: Users }, { label: "Active accounts", value: active, icon: CheckCircle2 }, { label: "Platform owners", value: staff.filter((m) => m.isRootAccess).length, icon: ShieldCheck }].map(({ label, value, icon: Icon }) => <div key={label} className="rounded-2xl border border-gray-200 bg-white p-5"><div className="flex justify-between text-gray-500"><span className="text-xs font-medium">{label}</span><Icon className="h-4 w-4 text-violet-600" /></div><p className="mt-2 text-2xl font-semibold text-gray-900">{value}</p></div>)}
    </div>
    <section className="rounded-2xl border border-gray-200 bg-white">
      <div className="border-b border-gray-100 px-5 py-4"><h2 className="text-sm font-semibold text-gray-900">Staff directory</h2><p className="mt-1 text-xs text-gray-500">Staff use assigned roles. Platform owners retain control of staff and permissions.</p></div>
      <div className="divide-y divide-gray-100">
        {staff.map((member) => <article key={member.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {member.avatar ? <img src={member.avatar} alt={`${member.name}'s profile photo`} className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-gray-200" /> : <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 text-sm font-semibold text-violet-700">{member.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</div>}
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold text-gray-900">{member.name}</h3>{member.id === currentUserId && <span className="text-xs text-gray-500">You</span>}</div><p className="break-all text-xs text-gray-500">{member.email}</p></div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-700">{member.isRootAccess ? "Platform owner" : member.roleLabel}</span>
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${member.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-600"}`}>{member.status.toLowerCase()}</span>
            {canManage && !member.isRootAccess && member.id !== currentUserId && <details className="relative" onClick={(event) => event.stopPropagation()}>
              <summary aria-label={`Actions for ${member.name}`} className="flex cursor-pointer list-none items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"><MoreHorizontal className="h-4 w-4" /> Actions</summary>
              <div className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-gray-200 bg-white p-1 shadow-lg" onClick={(event) => { if ((event.target as HTMLElement).closest("button")) event.currentTarget.closest("details")?.removeAttribute("open"); }}>
                {member.status !== "ARCHIVED" && <button type="button" onClick={() => openEditor(member)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"><Pencil className="h-4 w-4" /> Edit</button>}
                {member.status === "ARCHIVED" ? <button type="button" disabled={busy} onClick={() => void lifecycle(member, "restore")} className="w-full rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50">Restore</button> : <>
                  <button type="button" disabled={busy} onClick={() => void lifecycle(member, member.status === "ACTIVE" ? "deactivate" : "activate")} className="w-full rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50">{member.status === "ACTIVE" ? "Suspend" : "Enable"}</button>
                  <button type="button" disabled={busy} onClick={() => void lifecycle(member, "archive")} className="w-full rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50">Archive</button>
                </>}
                <button type="button" onClick={() => setDeleting(member)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /> Delete permanently</button>
              </div>
            </details>}
          </div>
        </article>)}
        {!staff.length && <p className="px-5 py-10 text-center text-sm text-gray-500">No platform staff accounts yet.</p>}
      </div>
    </section>
    <Sheet open={Boolean(editing)} onClose={() => { if (!busy) setEditing(null); }} title={editing === "new" ? "Add platform staff" : "Edit staff account"} description="Choose an operational role with limited platform permissions." width="md">
      <form onSubmit={save} className="p-6">
        <div className="mt-5 space-y-3">
          {([ ["firstName", "First name"], ["lastName", "Last name"], ["email", "Email address"], ["password", editing === "new" ? "Temporary password" : "New password (optional)"] ] as const).map(([key, label]) => <label key={key} className="block text-xs font-semibold text-gray-700">{label}<input type={key === "password" ? "password" : key === "email" ? "email" : "text"} required={key === "firstName" || key === "email" || (key === "password" && editing === "new")} minLength={key === "password" ? 8 : undefined} value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} className="mt-1.5 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm font-normal outline-none focus:border-violet-500" /></label>)}
          <label className="block text-xs font-semibold text-gray-700">Platform role<select required value={draft.roleId} onChange={(e) => setDraft({ ...draft, roleId: e.target.value })} className="mt-1.5 w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm font-normal">{roles.map((role) => <option key={role.id} value={role.id}>{role.label}</option>)}</select></label>
        </div>
        <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm">Cancel</button><button disabled={busy || !draft.roleId} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : editing === "new" ? "Add staff" : "Save changes"}</button></div>
      </form>
    </Sheet>
    {deleting && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Delete staff account"><div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"><h2 className="text-lg font-semibold text-gray-900">Permanently delete account?</h2><p className="mt-2 text-sm leading-6 text-gray-600">The account for {deleting.name} will be removed from the database. This cannot be undone. Support history will be retained, but other linked account records may be removed.</p><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} onClick={() => setDeleting(null)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm">Cancel</button><button type="button" disabled={busy} onClick={() => void deleteAccount(deleting)} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Delete permanently</button></div></div></div>}
  </>;
}
