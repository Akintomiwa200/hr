"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Inbox,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  X,
} from "lucide-react";
import { useAppEvents } from "@/hooks/use-app-events";
import { notify, readApiError } from "@/lib/toast";

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatInboxDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDay(value: string) {
  return new Date(value).toLocaleDateString("en-NG", {
    timeZone: "Africa/Lagos",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function formatTime(value: string) {
  return new Date(value).toLocaleTimeString("en-NG", {
    timeZone: "Africa/Lagos",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function endOfDemo(scheduledAt: string) {
  return new Date(new Date(scheduledAt).getTime() + 60 * 60_000).toISOString();
}

function todayInNigeria() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

const DEFAULT_DEMO_RESPONSE = `Hello,

Thanks for asking about Smart HR — I'm glad you'd like to see the platform.

I've proposed a one-hour walkthrough below. If that time suits you, we'll send the Google Meet link shortly before we start — normally about an hour before, or right away for short-notice demos. If you would prefer another time, just reply and I'll rearrange it.

We'll keep the session practical: a quick tour of the workspace, then time for your questions. You're welcome to invite colleagues who are part of the evaluation.

Looking forward to speaking with you.

Best regards,
The Smart HR Team`;

type DemoRequest = {
  id: string;
  email: string;
  status: "PENDING" | "RESPONDED";
  responseBody: string | null;
  respondedAt: string | null;
  respondedBy: string | null;
  createdAt: string;
  updatedAt: string;
  scheduledAt: string | null;
  reminderSentAt: string | null;
};

type GoogleStatus = {
  configured: boolean;
  connected: boolean;
  email: string | null;
};

function InboxSketch() {
  return (
    <svg viewBox="0 0 220 150" className="h-32 w-48 shrink-0" fill="none" aria-hidden="true">
      <path d="M27 43c0-8 6-14 14-14h138c8 0 14 6 14 14v78c0 8-6 14-14 14H41c-8 0-14-6-14-14V43Z" fill="#fff" stroke="#dcd5f7" strokeWidth="2" />
      <path d="M30 48l80 55 80-55" stroke="#7b61ff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M35 121l39-34M185 121l-39-34" stroke="#c9bff3" strokeWidth="2" strokeLinecap="round" />
      <rect x="133" y="8" width="70" height="58" rx="11" fill="#fffaf0" stroke="#f0b429" strokeWidth="2" transform="rotate(5 133 8)" />
      <path d="M137 29h61" stroke="#f0b429" strokeWidth="2" strokeLinecap="round" />
      <path d="M151 5v12M186 11v12" stroke="#f0b429" strokeWidth="2" strokeLinecap="round" />
      <circle cx="48" cy="128" r="9" fill="#eefbf3" stroke="#34a853" strokeWidth="2" />
      <path d="m44 128 3 3 6-6" stroke="#34a853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CalendarStatus({ status }: { status: GoogleStatus | null }) {
  if (!status) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3 text-xs text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Checking Google Calendar connection…
      </div>
    );
  }

  if (status.connected) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <div className="text-xs leading-5 text-emerald-800">
          <p className="font-semibold">Google Calendar is connected{status.email ? ` as ${status.email}` : ""}.</p>
          <p className="mt-0.5 text-emerald-700/80">The Meet event will be created when you send this reply.</p>
        </div>
      </div>
    );
  }

  if (status.configured) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div className="text-xs leading-5 text-amber-900">
          <p className="font-semibold">Connect Google Calendar to schedule this demo.</p>
          <p className="mt-0.5">
            <a href="/api/google/auth?returnTo=%2Fadmin%2Fcontrol%2Fdemo-requests" className="font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-950">
              Connect Google Calendar
            </a>{" "}
            before sending the invitation.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
      <div className="text-xs leading-5 text-amber-900">
        <p className="font-semibold">Google Calendar is not configured yet.</p>
        <p className="mt-0.5">
          Ask an administrator to set it up in{" "}
          <a href="/settings/integrations" className="font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-950">
            Integrations
          </a>
          .
        </p>
      </div>
    </div>
  );
}

export function DemoRequestInbox() {
  const router = useRouter();
  const [requests, setRequests] = useState<DemoRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "RESPONDED">("ALL");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState<string | null>(null);
  const [activeRequest, setActiveRequest] = useState<DemoRequest | null>(null);
  const [appointmentDate, setAppointmentDate] = useState("");
  const [appointmentTime, setAppointmentTime] = useState("");
  const [googleStatus, setGoogleStatus] = useState<GoogleStatus | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/demo-requests", { cache: "no-store" });
      if (!response.ok) throw new Error(await readApiError(response, "Could not load requests."));
      const data = await response.json();
      setRequests(data.requests ?? []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const timer = window.setInterval(() => { void load(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/google/status", { cache: "no-store" })
      .then(async (response) => (response.ok ? (await response.json()) as GoogleStatus : null))
      .then((status) => { if (!cancelled) setGoogleStatus(status); })
      .catch(() => { if (!cancelled) setGoogleStatus(null); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("google");
    if (!result) return;

    if (result === "connected") {
      notify.success("Google Calendar connected. You can schedule demos now.");
    } else if (result === "denied") {
      notify.error("Google Calendar connection was cancelled. Try again when you're ready.");
    } else if (result === "not-configured") {
      notify.error("Google Calendar is not configured for this app yet.");
    } else {
      notify.error("Google Calendar could not be connected. Check the OAuth redirect URI and try again.");
    }

    params.delete("google");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, []);

  useAppEvents({ types: ["demo_request_updated"], onEvent: () => { void load(); } });

  const visible = useMemo(
    () => requests.filter((item) => filter === "ALL" || item.status === filter),
    [requests, filter]
  );
  const pending = requests.filter((item) => item.status === "PENDING").length;

  const scheduledAt = appointmentDate && appointmentTime ? `${appointmentDate}T${appointmentTime}:00+01:00` : "";

  function openDetails(item: DemoRequest) {
    router.push(`/admin/control/demo-requests/${item.id}`);
  }

  const openReply = useCallback((item: DemoRequest) => {
    setActiveRequest(item);
    setAppointmentDate("");
    setAppointmentTime("");
    setDrafts((current) => ({ ...current, [item.id]: current[item.id] || DEFAULT_DEMO_RESPONSE }));
  }, []);

  useEffect(() => {
    const replyId = new URLSearchParams(window.location.search).get("reply");
    if (!replyId) return;
    const item = requests.find((request) => request.id === replyId);
    if (!item) return;
    const timer = window.setTimeout(() => openReply(item), 0);
    const params = new URLSearchParams(window.location.search);
    params.delete("reply");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    return () => window.clearTimeout(timer);
  }, [requests, openReply]);

  async function reply(item: DemoRequest) {
    const message = (drafts[item.id] ?? "").trim();
    if (!message) {
      notify.error("Write a short note before sending.");
      return;
    }
    if (!scheduledAt) {
      notify.error("Choose a demo date and start time.");
      return;
    }
    if (!googleStatus?.connected) {
      notify.error("Use “Connect Google Calendar” above, then come back to send the invitation.");
      return;
    }

    setSending(item.id);
    try {
      const response = await fetch(`/api/admin/demo-requests/${item.id}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, scheduledAt }),
      });
      if (!response.ok) throw new Error(await readApiError(response, "Could not send the response."));
      const data = await response.json();
      setRequests((current) => current.map((request) => (request.id === item.id ? data.request : request)));
      setDrafts((current) => ({ ...current, [item.id]: "" }));
      setActiveRequest(null);
      setAppointmentDate("");
      setAppointmentTime("");
      const shortNotice = new Date(scheduledAt).getTime() <= Date.now() + 60 * 60_000;
      notify.success(
        shortNotice
          ? `Reply sent. The Google Meet link is being emailed now for ${formatDay(scheduledAt)}.`
          : `Reply sent and demo scheduled for ${formatDay(scheduledAt)}.`
      );
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "Could not send the response.");
    } finally {
      setSending(null);
    }
  }

  const tabs = [
    { key: "ALL" as const, label: "All requests", value: requests.length, note: "Every demo enquiry", icon: Inbox },
    { key: "PENDING" as const, label: "Needs a reply", value: pending, note: "Waiting on your team", icon: Clock3 },
    { key: "RESPONDED" as const, label: "Replied", value: requests.length - pending, note: "Demo invitation sent", icon: CheckCircle2 },
  ];

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl border border-[#e9e4f8] bg-gradient-to-br from-[#f8f6ff] via-white to-[#fffaf3] px-6 py-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-600">Request Portal</p>
            <h2 className="mt-2 text-xl font-semibold text-gray-900">Demo requests from the website land here.</h2>
            <p className="mt-2 text-sm leading-6 text-gray-600">
              Open a request, choose a one-hour slot in WAT, and send a reply. Smart HR creates the Meet event and emails the link shortly before the demo — right away for short-notice bookings. Click any card to see the full details and the Meet link.
            </p>
          </div>
          <InboxSketch />
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        {tabs.map((tab) => {
          const TabIcon = tab.icon;
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={`flex items-center justify-between gap-4 rounded-xl border px-5 py-4 text-left transition ${
                active ? "border-violet-200 bg-violet-50/70" : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/60"
              }`}
            >
              <span className="flex items-start gap-3">
                <span className={`mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg ${active ? "bg-white text-violet-600" : "bg-gray-100 text-gray-500"}`}>
                  <TabIcon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-gray-800">{tab.label}</span>
                  <span className="mt-0.5 block text-xs text-gray-500">{tab.note}</span>
                </span>
              </span>
              <span className={`text-2xl font-semibold tabular-nums ${active ? "text-violet-700" : "text-gray-900"}`}>{tab.value}</span>
            </button>
          );
        })}
      </div>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Demo requests</h2>
            <p className="mt-1 text-xs text-gray-500">New messages from the website appear here as soon as they arrive.</p>
          </div>
          <button
            onClick={() => { setLoading(true); void load(); }}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-600 transition hover:bg-gray-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </header>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading requests…
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-rose-600">{error}</p>
            <button onClick={() => { setLoading(true); void load(); }} className="mt-3 text-sm font-medium text-violet-700">Try again</button>
          </div>
        ) : visible.length === 0 ? (
          <div className="p-12 text-center">
            <InboxSketch />
            <p className="mt-2 text-sm font-semibold text-gray-800">{requests.length ? "Nothing in this view" : "Your request inbox is clear"}</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-gray-500">
              {requests.length ? "Try another tab to see the rest of the requests." : "When someone asks for a demo on the website, it will appear here."}
            </p>
          </div>
        ) : (
          <div className="space-y-3 p-4 sm:p-5">
            {visible.map((item) => {
              const isPending = item.status === "PENDING";
              return (
                <article
                  key={item.id}
                  tabIndex={0}
                  aria-label={`Open details for ${item.email}`}
                  onClick={() => openDetails(item)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openDetails(item);
                    }
                  }}
                  className="cursor-pointer overflow-hidden rounded-xl border border-[#e6e7ec] bg-white transition hover:border-[#cfc7e9] hover:shadow-[0_10px_30px_rgba(23,21,43,0.05)] focus:outline-none focus:ring-2 focus:ring-violet-200"
                >
                  <div className="flex items-start gap-4 px-5 py-5">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                      isPending ? "bg-[#f3efff] text-[#5b43c5]" : "bg-emerald-50 text-emerald-700"
                    }`}>
                      {item.email.slice(0, 1).toUpperCase()}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`h-1.5 w-1.5 rounded-full ${isPending ? "bg-amber-500" : "bg-emerald-500"}`} aria-hidden="true" />
                            <h3 className="text-[15px] font-semibold text-gray-900">
                              {isPending ? "Demo request" : "Demo reply sent"}
                            </h3>
                            {isPending && (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">New</span>
                            )}
                          </div>
                          <a href={`mailto:${item.email}`} onClick={(event) => event.stopPropagation()} className="mt-1 block max-w-full truncate text-sm text-gray-600 hover:text-violet-700">
                            {item.email}
                          </a>
                        </div>
                        <time dateTime={item.createdAt} className="shrink-0 text-xs text-gray-400">
                          {formatInboxDate(item.createdAt)} WAT
                        </time>
                      </div>

                      {isPending ? (
                        <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-600">
                          Asked for a Smart HR walkthrough from the website. They left only an email address.
                        </p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          <p className="line-clamp-2 whitespace-pre-wrap text-sm leading-6 text-gray-600">{item.responseBody}</p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                            <span className="inline-flex items-center gap-1.5">
                              <Mail className="h-3.5 w-3.5" />
                              {item.reminderSentAt
                                ? `Meet link sent ${formatDate(item.reminderSentAt)} WAT`
                                : "Meet link arrives 1 hour before"}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f0f4] bg-[#fcfcfe] px-5 py-3">
                    {isPending ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-xs text-gray-500">
                          <Clock3 className="h-3.5 w-3.5" />
                          Waiting for a reply
                        </span>
                        <button
                          onClick={(event) => { event.stopPropagation(); openReply(item); }}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#17152b] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#2c264c]"
                        >
                          Reply &amp; schedule
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-xs text-gray-500">
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Reply sent {formatDate(item.respondedAt)} WAT
                        </span>
                        {item.scheduledAt && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5b43c5]">
                            <CalendarDays className="h-3.5 w-3.5" />
                            Demo {formatDay(item.scheduledAt)} · {formatTime(item.scheduledAt)}–{formatTime(endOfDemo(item.scheduledAt))} WAT
                          </span>
                        )}
                      </>
                    )}
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {activeRequest && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#17152b]/25 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && sending !== activeRequest.id) setActiveRequest(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="compose-demo-title"
            className="flex h-full w-full max-w-[620px] flex-col border-l border-[#e8e4dc] bg-[#fbfaf8] shadow-2xl"
          >
            <header className="border-b border-[#e8e4dc] bg-white px-6 py-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-700">1</span>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-violet-600">Reply &amp; schedule</p>
                  </div>
                  <h2 id="compose-demo-title" className="mt-2 text-xl font-semibold text-gray-900">
                    Write a note, we’ll handle the meeting.
                  </h2>
                  <p className="mt-1 break-all text-sm text-gray-500">
                    To <a href={`mailto:${activeRequest.email}`} className="font-medium text-violet-700 hover:underline">{activeRequest.email}</a>
                    {" · "}received {formatDate(activeRequest.createdAt)} WAT
                  </p>
                </div>
                <button
                  aria-label="Close response drawer"
                  disabled={sending === activeRequest.id}
                  onClick={() => setActiveRequest(null)}
                  className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 disabled:opacity-50"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </header>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
              <CalendarStatus status={googleStatus} />

              <section className="rounded-2xl border border-[#e6e2d9] bg-white p-5 shadow-[0_1px_2px_rgba(23,21,43,0.03)]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">Pick a time for the demo</h3>
                    <p className="mt-1 text-xs leading-5 text-gray-500">Times use West Africa Time (WAT). We’ll hold the hour for this request.</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-violet-50 px-3 py-1 text-xs font-medium text-violet-700">1 hour</span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-medium text-gray-700">
                    Demo date
                    <input
                      required
                      type="date"
                      min={todayInNigeria()}
                      value={appointmentDate}
                      onChange={(event) => setAppointmentDate(event.target.value)}
                      className="mt-1.5 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                    />
                  </label>
                  <label className="text-xs font-medium text-gray-700">
                    Start time
                    <input
                      required
                      type="time"
                      value={appointmentTime}
                      onChange={(event) => setAppointmentTime(event.target.value)}
                      className="mt-1.5 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                    />
                  </label>
                </div>

                {scheduledAt && (
                  <div className="mt-4 flex items-center gap-3 rounded-xl border border-violet-100 bg-violet-50/60 px-4 py-3">
                    <CalendarCheck2 className="h-5 w-5 shrink-0 text-violet-600" />
                    <div className="text-xs text-violet-900">
                      <p className="font-semibold">
                        {formatDay(scheduledAt)} · {formatTime(scheduledAt)}–{formatTime(endOfDemo(scheduledAt))} WAT
                      </p>
                      <p className="mt-0.5 text-violet-700/80">Smart HR will create the Google Meet event for this slot.</p>
                    </div>
                  </div>
                )}

                <p className="mt-4 border-t border-gray-100 pt-3 text-xs leading-5 text-gray-500">
                  The Meet link is generated automatically and emailed to the customer and Super Admins shortly before the demo — immediately when the demo is less than an hour away. You can open any card after scheduling to join from the details view. Google Calendar must be connected first.
                </p>
              </section>

              <section className="rounded-2xl border border-[#e6e2d9] bg-white p-5 shadow-[0_1px_2px_rgba(23,21,43,0.03)]">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-gray-900">Your note</h3>
                  <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-medium text-gray-600">Editable draft</span>
                </div>
                <p className="mt-1 text-xs leading-5 text-gray-500">
                  Keep it natural. We add the date, time, and meeting details for you.
                </p>
                <textarea
                  id="demo-reply-message"
                  rows={13}
                  maxLength={5000}
                  autoFocus
                  value={drafts[activeRequest.id] ?? ""}
                  onChange={(event) => setDrafts((current) => ({ ...current, [activeRequest.id]: event.target.value }))}
                  className="mt-3 w-full resize-y rounded-lg border border-gray-200 bg-[repeating-linear-gradient(to_bottom,transparent,transparent_27px,#f1eefb_28px)] px-3.5 py-3 text-sm leading-7 text-gray-800 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                />
                <div className="mt-2 flex items-center justify-between text-[11px] text-gray-400">
                  <span>Written by you, sent from Smart HR.</span>
                  <span>{(drafts[activeRequest.id] ?? "").length.toLocaleString()} / 5,000</span>
                </div>
              </section>

              <section className="rounded-2xl border border-dashed border-violet-200 bg-violet-50/40 p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-violet-900">
                  <Mail className="h-4 w-4" />
                  What they’ll receive
                </div>
                <ul className="mt-3 space-y-2 text-xs leading-5 text-violet-900/80">
                  <li className="flex items-start gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600" />Your note, written in your voice.</li>
                  <li className="flex items-start gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600" />The proposed date and time in WAT.</li>
                  <li className="flex items-start gap-2"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600" />A note that the Meet link arrives shortly before the demo.</li>
                </ul>
              </section>
            </div>

            <footer className="flex items-center justify-between gap-3 border-t border-[#e8e4dc] bg-white px-6 py-4">
              <button
                disabled={sending === activeRequest.id}
                onClick={() => setActiveRequest(null)}
                className="rounded-lg px-4 py-2.5 text-sm font-medium text-gray-600 transition hover:bg-gray-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                disabled={
                  sending === activeRequest.id ||
                  !googleStatus?.connected ||
                  !(drafts[activeRequest.id] ?? "").trim() ||
                  !scheduledAt
                }
                onClick={() => void reply(activeRequest)}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending === activeRequest.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {sending === activeRequest.id ? "Sending & scheduling…" : "Send & schedule"}
              </button>
            </footer>
          </section>
        </div>
      )}

    </div>
  );
}
