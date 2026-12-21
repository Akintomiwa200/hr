"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Clipboard,
  ClipboardCheck,
  ExternalLink,
  Loader2,
  RefreshCw,
  ScrollText,
} from "lucide-react";
import { notify } from "@/lib/toast";

export function AuditDetailActions({
  eventId,
  eventJson,
  links,
  backHref = "/admin/control/ledger#billing-audit-trail",
  backLabel = "Full audit trail",
}: {
  eventId: string;
  eventJson: string;
  links: Array<{ label: string; href: string }>;
  backHref?: string;
  backLabel?: string;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState<"json" | "id" | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  async function copy(kind: "json" | "id") {
    const value = kind === "json" ? eventJson : eventId;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      notify.success(kind === "json" ? "Event JSON copied" : "Event ID copied");
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      notify.error("Could not copy to clipboard");
    }
  }

  function refresh() {
    setRefreshing(true);
    router.refresh();
    window.setTimeout(() => setRefreshing(false), 600);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <h2 className="text-[13px] font-semibold text-gray-900">Event actions</h2>
        <p className="mt-1 text-[12px] text-gray-500">
          Audit records are immutable. Copy the payload or jump to the related record.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl bg-[#7B61FF] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#6c53f0] disabled:opacity-60"
          >
            {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Refresh now
          </button>
          <button
            type="button"
            onClick={() => copy("json")}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3.5 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
          >
            {copied === "json" ? <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" /> : <Clipboard className="h-3.5 w-3.5" />}
            Copy event JSON
          </button>
          <button
            type="button"
            onClick={() => copy("id")}
            className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3.5 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
          >
            {copied === "id" ? <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" /> : <Clipboard className="h-3.5 w-3.5" />}
            Copy event ID
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {links.map((link) => (
            <Link
              key={`${link.label}-${link.href}`}
              href={link.href}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
            >
              {link.label} <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          ))}
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-[12px] font-semibold text-gray-700 hover:border-violet-200 hover:text-[#7B61FF]"
          >
            <ScrollText className="h-3.5 w-3.5" /> {backLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
