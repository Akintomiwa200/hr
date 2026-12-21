"use client";

import { useState } from "react";
import { useRealtimeStatus } from "@/hooks/use-app-events";

/** Small connection badge shared by the ledger list and audit detail pages. */
export function LedgerLiveStatus({ compact = false }: { compact?: boolean }) {
  const [connected, setConnected] = useState(false);
  useRealtimeStatus(setConnected);

  return (
    <span
      title={
        connected
          ? "Realtime updates connected — this view refreshes automatically"
          : "Reconnecting to realtime updates"
      }
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold ${
        connected
          ? "bg-emerald-50 text-emerald-700"
          : "bg-amber-50 text-amber-700"
      } ${compact ? "px-2 py-0.5 text-[9.5px]" : "px-2.5 py-1 text-[10px]"}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          connected ? "animate-pulse bg-emerald-500" : "bg-amber-500"
        }`}
      />
      {connected ? "LIVE" : "CONNECTING"}
    </span>
  );
}
