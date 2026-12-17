"use client";

import { Copy } from "lucide-react";
import { notify } from "@/lib/toast";

export function CopyDemoMeetLink({ link }: { link: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      notify.success("Google Meet link copied.");
    } catch {
      notify.error("Could not copy the link. Select it and copy it from your browser.");
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50"
    >
      <Copy className="h-4 w-4" />
      Copy link
    </button>
  );
}
