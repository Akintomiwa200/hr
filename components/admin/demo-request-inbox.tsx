"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, Clock3, Inbox, Loader2, Mail, RefreshCw, Send, X } from "lucide-react";
import { useAppEvents } from "@/hooks/use-app-events";
import { notify, readApiError } from "@/lib/toast";

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function todayInNigeria() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
}

const DEFAULT_DEMO_RESPONSE = `Hello,

Thank you for requesting a Smart HR demonstration. We appreciate your interest and would be pleased to show you how the platform can support your organization's people operations.

During the session, our team will guide you through the main Smart HR workspace and demonstrate how teams manage employee records, attendance, leave requests and approvals, payroll workflows, recruitment, performance, and HR reports. We will focus the walkthrough on practical workflows and answer questions about how the platform may fit your team's needs.

Your proposed demo date and time are shown below. Please reply to confirm that the proposed time works for you. If it does not, reply with a more convenient date and time and we will coordinate another slot.

For planning, please allow around 30 to 45 minutes for the walkthrough and discussion. You are welcome to invite colleagues who are involved in evaluating or managing HR systems. The meeting link will be sent to you and the Smart HR host one hour before the session begins.

To help us tailor the demonstration, you can reply with your organization's name, approximate team size, the HR processes you are most interested in, and any questions you would especially like us to cover. This information is optional; we can also discuss it during the session.

We look forward to meeting with you and introducing you to Smart HR.

Kind regards,
The Smart HR Team`;

type DemoRequest = {
  id: string; email: string; status: "PENDING" | "RESPONDED"; responseBody: string | null;
  respondedAt: string | null; respondedBy: string | null; createdAt: string; updatedAt: string;
  scheduledAt: string | null;
  reminderSentAt: string | null;
};

export function DemoRequestInbox() {
  const [requests, setRequests] = useState<DemoRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "RESPONDED">("ALL");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<string | null>(null);
  const [activeRequest, setActiveRequest] = useState<DemoRequest | null>(null);
  const [appointmentDate, setAppointmentDate] = useState("");
  const [appointmentTime, setAppointmentTime] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/demo-requests", { cache: "no-store" });
      if (!response.ok) throw new Error(await readApiError(response, "Could not load requests."));
      const data = await response.json();
      setRequests(data.requests ?? []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load requests.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  useEffect(() => {
    const timer = window.setInterval(() => { void load(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);
  useAppEvents({ types: ["demo_request_updated"], onEvent: () => { void load(); } });

  const visible = useMemo(() => requests.filter((item) => filter === "ALL" || item.status === filter), [requests, filter]);
  const pending = requests.filter((item) => item.status === "PENDING").length;

  async function reply(item: DemoRequest) {
    const message = (drafts[item.id] ?? "").trim();
    if (!message) { notify.error("Write a response before sending."); return; }
    if (!appointmentDate || !appointmentTime) { notify.error("Choose a demo date and time before sending."); return; }
    setSending(item.id);
    try {
      // The picker is explicitly in Nigeria time (UTC+01:00), regardless of the
      // browser machine's configured timezone.
      const scheduledAt = `${appointmentDate}T${appointmentTime}:00+01:00`;
      const response = await fetch(`/api/admin/demo-requests/${item.id}/respond`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, scheduledAt }),
      });
      if (!response.ok) throw new Error(await readApiError(response, "Could not send the response."));
      const data = await response.json();
      setRequests((current) => current.map((request) => request.id === item.id ? data.request : request));
      setDrafts((current) => ({ ...current, [item.id]: "" }));
      setActiveRequest(null);
      setAppointmentDate("");
      setAppointmentTime("");
      notify.success(`Response emailed to ${item.email}.`);
    } catch (e) { notify.error(e instanceof Error ? e.message : "Could not send the response."); }
    finally { setSending(null); }
  }

  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-3">
      {[{ label: "All requests", value: requests.length, key: "ALL" as const }, { label: "Awaiting reply", value: pending, key: "PENDING" as const }, { label: "Responded", value: requests.length - pending, key: "RESPONDED" as const }].map((stat) =>
        <button key={stat.key} onClick={() => setFilter(stat.key)} className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition ${filter === stat.key ? "border-violet-300 ring-2 ring-violet-100" : "border-gray-100 hover:border-gray-200"}`}>
          <span className="text-xs text-gray-500">{stat.label}</span><span className="mt-1 block text-2xl font-bold text-gray-900">{stat.value}</span>
        </button>)}
    </div>
    <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
        <div><h2 className="text-sm font-semibold text-gray-900">Demo requests</h2><p className="mt-1 text-xs text-gray-500">New requests appear here as soon as they are submitted.</p></div>
        <button onClick={() => { setLoading(true); void load(); }} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"><RefreshCw className="h-3.5 w-3.5" />Refresh</button>
      </header>
      {loading ? <div className="flex items-center justify-center gap-2 p-12 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />Loading requests…</div>
        : error ? <div className="p-8 text-center"><p className="text-sm text-rose-600">{error}</p><button onClick={() => { setLoading(true); void load(); }} className="mt-3 text-sm font-medium text-violet-700">Try again</button></div>
        : visible.length === 0 ? <div className="p-12 text-center"><Inbox className="mx-auto mb-3 h-7 w-7 text-gray-300" /><p className="text-sm font-medium text-gray-700">{requests.length ? "No requests in this view" : "No demo requests yet"}</p><p className="mt-1 text-xs text-gray-500">Requests submitted from the website will appear here.</p></div>
        : <div className="divide-y divide-gray-100">{visible.map((item) => <article key={item.id} className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><span className="rounded-xl bg-violet-50 p-2.5 text-violet-600"><Mail className="h-4 w-4" /></span><div className="min-w-0"><a className="break-all text-sm font-semibold text-gray-900 hover:text-violet-700" href={`mailto:${item.email}`}>{item.email}</a><p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500"><Clock3 className="h-3.5 w-3.5" />Received {formatDate(item.createdAt)}</p></div></div><span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.status === "PENDING" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{item.status === "PENDING" ? "AWAITING REPLY" : "RESPONDED"}</span></div>
          {item.status === "PENDING" ? <div className="mt-4 flex flex-wrap items-center justify-between gap-2"><span className="text-[11px] text-gray-400">Reply to {item.email} and propose a demo time</span><button onClick={() => { setActiveRequest(item); setAppointmentDate(""); setAppointmentTime(""); setDrafts((current) => ({ ...current, [item.id]: current[item.id] || DEFAULT_DEMO_RESPONSE })); }} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-violet-700"><Mail className="h-3.5 w-3.5" />Response</button></div>
            : <div className="mt-4 rounded-xl bg-gray-50 p-4"><p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Response sent {formatDate(item.respondedAt)}</p>{item.scheduledAt && <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-violet-700"><CalendarDays className="h-3.5 w-3.5" />Proposed demo: {formatDate(item.scheduledAt)} WAT</p>}{item.scheduledAt && <p className="mb-2 text-xs text-gray-600">Google Meet link: generated for the reminder email{item.reminderSentAt ? ` · Reminder sent ${formatDate(item.reminderSentAt)}` : " · Reminder will be sent one hour before"}</p>}<p className="whitespace-pre-wrap text-sm leading-6 text-gray-700">{item.responseBody}</p></div>}
        </article>)}</div>}
    </section>
    {activeRequest && <div className="fixed inset-0 z-50 flex justify-end bg-gray-950/35" onMouseDown={(event) => { if (event.target === event.currentTarget && sending !== activeRequest.id) setActiveRequest(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="compose-demo-title" className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between border-b border-gray-100 px-6 py-5"><div><p className="text-xs font-semibold uppercase tracking-wide text-violet-600">Request response</p><h2 id="compose-demo-title" className="mt-1 text-lg font-bold text-gray-900">Compose demo follow-up</h2><p className="mt-1 break-all text-sm text-gray-500">To: {activeRequest.email}</p></div><button aria-label="Close response panel" disabled={sending === activeRequest.id} onClick={() => setActiveRequest(null)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X className="h-5 w-5" /></button></header>
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          <div className="rounded-xl border border-violet-100 bg-violet-50/70 p-4"><div className="flex items-center gap-2 text-sm font-semibold text-violet-900"><CalendarDays className="h-4 w-4" />Schedule the live demo</div><p className="mt-1 text-xs leading-5 text-violet-800">Choose the date and start time. Smart HR will create a Google Meet link automatically and email it to the customer and Super Admins one hour before the demo. Times use West Africa Time (WAT).</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium text-gray-700">Demo date<input required type="date" min={todayInNigeria()} value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} className="mt-1.5 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" /></label><label className="text-xs font-medium text-gray-700">Start time<input required type="time" value={appointmentTime} onChange={(e) => setAppointmentTime(e.target.value)} className="mt-1.5 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" /></label></div>
            <p className="mt-3 text-xs text-gray-600">The Meet link is generated automatically and kept off this screen. Google Calendar must be connected for Smart HR to schedule the meeting.</p>
          </div>
          <div><label htmlFor="demo-reply-message" className="mb-1.5 block text-sm font-semibold text-gray-800">Your email response</label><p className="mb-3 text-xs leading-5 text-gray-500">A detailed reply is filled in for you, including the demo agenda, what to expect, and how to confirm the proposed time. You can personalize it before sending.</p><textarea id="demo-reply-message" rows={16} maxLength={5000} autoFocus value={drafts[activeRequest.id] ?? ""} onChange={(e) => setDrafts((current) => ({ ...current, [activeRequest.id]: e.target.value }))} placeholder="Your detailed response will appear here." className="w-full resize-y rounded-xl border border-gray-200 px-3 py-3 text-sm leading-6 text-gray-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" /><div className="mt-1 text-right text-[11px] text-gray-400">{(drafts[activeRequest.id] ?? "").length}/5000</div></div>
          <div className="rounded-lg border border-gray-100 p-3 text-xs leading-5 text-gray-500">The initial email will include your message, the proposed date and time in WAT, and notice that the meeting link will arrive one hour before the demo. At that time, the join link will be sent to the customer and Super Admins.</div>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-6 py-4"><button disabled={sending === activeRequest.id} onClick={() => setActiveRequest(null)} className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button><button disabled={sending === activeRequest.id || !(drafts[activeRequest.id] ?? "").trim() || !appointmentDate || !appointmentTime} onClick={() => void reply(activeRequest)} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50">{sending === activeRequest.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{sending === activeRequest.id ? "Sending email…" : "Send email"}</button></footer>
      </section>
    </div>}
  </div>;
}
