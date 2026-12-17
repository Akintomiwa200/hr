import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Inbox,
  Mail,
  MessageSquareText,
  Send,
  Video,
} from "lucide-react";
import { CopyDemoMeetLink } from "@/components/admin/copy-demo-meet-link";
import { DemoRequestDetailLive } from "@/components/admin/demo-request-detail-live";
import { prisma } from "@/lib/prisma";
import { renderDemoRequestReply } from "@/lib/demo-request-email";
import { platformAdminName, requirePlatformAdmin } from "@/lib/platform-control";

type Params = { params: Promise<{ id: string }> };

function formatWAT(value: Date) {
  return new Date(value).toLocaleString("en-NG", {
    timeZone: "Africa/Lagos",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export default async function DemoRequestDetailsPage({ params }: Params) {
  await requirePlatformAdmin();
  const { id } = await params;
  const request = await prisma.demoRequest.findUnique({ where: { id } });
  if (!request) notFound();

  const responder = request.respondedBy
    ? await prisma.user.findUnique({
        where: { id: request.respondedBy },
        select: { email: true, preferences: true },
      })
    : null;
  const responderName = responder
    ? platformAdminName(responder.preferences, responder.email)
    : "Smart HR Team";
  const meetingEnd = request.scheduledAt
    ? new Date(request.scheduledAt.getTime() + 60 * 60_000)
    : null;
  const sentEmail = request.responseBody
    ? renderDemoRequestReply({
        email: request.email,
        message: request.responseBody,
        receivedAt: request.createdAt,
        scheduledAt: request.scheduledAt ?? undefined,
        meetingLink: request.meetingLink ?? undefined,
      })
    : null;
  const emailSubject = request.sentEmailSubject ?? sentEmail?.subject ?? null;
  const emailBody = request.sentEmailBody ?? sentEmail?.text ?? null;

  return (
    <div className="w-full space-y-5">
      <DemoRequestDetailLive />

      <Link
        href="/admin/control/demo-requests"
        className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 transition hover:text-violet-700"
      >
        <ArrowLeft className="h-4 w-4" />Request Portal
      </Link>

      <section className="relative overflow-hidden rounded-2xl bg-[#17152b] px-6 py-7 text-white sm:px-8">
        <div className="absolute -right-12 -top-20 h-64 w-64 rounded-full border border-white/10" />
        <div className="absolute -right-2 -top-10 h-44 w-44 rounded-full border border-white/10" />
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.17em] text-violet-200">Request conversation</p>
            <h1 className="mt-3 break-all text-2xl font-semibold tracking-tight sm:text-3xl">{request.email}</h1>
            <p className="mt-2 text-sm text-white/65">Received from the Smart HR homepage · {formatWAT(request.createdAt)} WAT</p>
          </div>
          <span className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${request.status === "PENDING" ? "border-amber-200/25 bg-amber-200/10 text-amber-100" : "border-emerald-200/25 bg-emerald-200/10 text-emerald-100"}`}>
            {request.status === "PENDING" ? "Awaiting your reply" : "Reply sent"}
          </span>
        </div>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="overflow-hidden rounded-2xl border border-[#e8e4dc] bg-white">
          <header className="border-b border-[#eeeae3] px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2 text-gray-900">
              <MessageSquareText className="h-4 w-4 text-violet-600" />
              <h2 className="text-base font-semibold">Messages</h2>
            </div>
            <p className="mt-1 text-xs text-gray-500">The enquiry received and the exact email sent from Smart HR.</p>
          </header>

          <div className="space-y-0 px-5 py-5 sm:px-6 sm:py-6">
            <article className="relative border-l border-dashed border-violet-200 pb-7 pl-7">
              <span className="absolute -left-[17px] top-0 flex h-8 w-8 items-center justify-center rounded-full border border-violet-100 bg-violet-50 text-violet-700">
                <Inbox className="h-4 w-4" />
              </span>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-gray-900">Demo request received</p>
                  <p className="mt-0.5 text-xs text-gray-500">From the Smart HR homepage</p>
                </div>
                <time dateTime={request.createdAt.toISOString()} className="text-xs text-gray-400">{formatWAT(request.createdAt)} WAT</time>
              </div>
              <div className="mt-3 rounded-xl rounded-tl-sm bg-[#f7f5fc] px-4 py-4 text-sm leading-6 text-gray-700">
                The visitor asked to see a Smart HR demo and left this contact email: <a href={`mailto:${request.email}`} className="font-medium text-violet-700 hover:underline">{request.email}</a>.
                <p className="mt-2 text-xs leading-5 text-gray-500">The homepage form did not collect a name, company, phone number, or written message.</p>
              </div>
            </article>

            {request.respondedAt && emailBody ? (
              <article className="relative pl-7">
                <span className="absolute -left-[17px] top-0 flex h-8 w-8 items-center justify-center rounded-full border border-emerald-100 bg-emerald-50 text-emerald-700">
                  <Send className="h-4 w-4" />
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">Email sent</p>
                    <p className="mt-0.5 text-xs text-gray-500">From {responderName} · to {request.email}</p>
                  </div>
                  <time dateTime={request.respondedAt.toISOString()} className="text-xs text-gray-400">{formatWAT(request.respondedAt)} WAT</time>
                </div>
                <div className="mt-3 overflow-hidden rounded-xl rounded-tl-sm border border-[#e8e4dc] bg-[#fffefa]">
                  <div className="border-b border-[#eeeae3] bg-[#fcfaf5] px-4 py-3">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-gray-400">Subject</p>
                    <p className="mt-1 text-sm font-medium text-gray-800">{emailSubject}</p>
                  </div>
                  <pre className="whitespace-pre-wrap break-words px-4 py-4 font-sans text-sm leading-6 text-gray-700">{emailBody}</pre>
                </div>
              </article>
            ) : (
              <article className="relative pl-7">
                <span className="absolute -left-[17px] top-0 flex h-8 w-8 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-500">
                  <Mail className="h-4 w-4" />
                </span>
                <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-4">
                  <p className="text-sm font-medium text-gray-800">No email has been sent yet.</p>
                  <p className="mt-1 text-xs leading-5 text-gray-500">Reply from the Request Portal to schedule the demo and send the invitation.</p>
                  <Link href={`/admin/control/demo-requests?reply=${encodeURIComponent(request.id)}`} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-violet-700 hover:text-violet-900">
                    Reply &amp; schedule <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="overflow-hidden rounded-2xl border border-[#e8e4dc] bg-white">
            <div className="bg-[#f6f3ff] px-5 py-4">
              <div className="flex items-center gap-2 text-violet-900">
                <CalendarDays className="h-4 w-4" />
                <h2 className="text-sm font-semibold">Demo appointment</h2>
              </div>
            </div>
            <div className="p-5">
              {request.scheduledAt && meetingEnd ? (
                <>
                  <p className="text-sm font-semibold leading-6 text-gray-900">{formatWAT(request.scheduledAt)}</p>
                  <p className="mt-1 text-xs text-gray-500">60 minutes · ends {meetingEnd.toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true })} WAT</p>
                  {request.meetingLink ? (
                    <div className="mt-4 rounded-xl bg-[#17152b] p-4 text-white">
                      <div className="flex items-center gap-2 text-sm font-semibold"><Video className="h-4 w-4 text-violet-200" />Google Meet</div>
                      <p className="mt-2 break-all text-xs leading-5 text-white/65">{request.meetingLink}</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <a href={request.meetingLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2.5 text-sm font-semibold text-[#17152b] transition hover:bg-violet-50">
                          Join meeting <ArrowUpRight className="h-4 w-4" />
                        </a>
                        <CopyDemoMeetLink link={request.meetingLink} />
                      </div>
                    </div>
                  ) : <p className="mt-4 rounded-lg bg-gray-50 p-3 text-sm text-gray-500">Meet link has not been created yet.</p>}
                </>
              ) : (
                <p className="text-sm leading-6 text-gray-500">No time is booked yet. Schedule a reply to create a one-hour Google Meet event.</p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-[#e8e4dc] bg-white p-5">
            <div className="flex items-center gap-2 text-gray-800"><Clock3 className="h-4 w-4 text-gray-500" /><h2 className="text-sm font-semibold">Delivery</h2></div>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3"><dt className="text-gray-500">Reply</dt><dd className="text-right font-medium text-gray-800">{request.respondedAt ? "Sent" : "Not sent"}</dd></div>
              <div className="flex items-start justify-between gap-3"><dt className="text-gray-500">Meet link reminder</dt><dd className="text-right font-medium text-gray-800">{request.reminderSentAt ? `Sent ${formatWAT(request.reminderSentAt)}` : request.scheduledAt ? "Due one hour before" : "Not scheduled"}</dd></div>
            </dl>
          </section>

          {request.respondedAt && responder && (
            <p className="flex items-center gap-2 px-1 text-xs text-gray-500"><CheckCircle2 className="h-4 w-4 text-emerald-600" />Handled by {responderName}</p>
          )}
        </aside>
      </div>
    </div>
  );
}
