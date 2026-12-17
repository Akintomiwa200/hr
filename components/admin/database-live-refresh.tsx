"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppEvents } from "@/hooks/use-app-events";
import { scheduleRouterRefresh } from "@/hooks/use-soft-refresh";

/** Refresh database totals from platform events, with a visible-tab catch-up poll. */
export function DatabaseLiveRefresh() {
  const router = useRouter();

  useAppEvents({
    onEvent: (type) => {
      if (type) scheduleRouterRefresh(() => router.refresh());
    },
  });

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        scheduleRouterRefresh(() => router.refresh(), 0);
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [router]);

  return null;
}
