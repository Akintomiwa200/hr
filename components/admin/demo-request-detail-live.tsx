"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppEvents } from "@/hooks/use-app-events";

export function DemoRequestDetailLive() {
  const router = useRouter();
  useAppEvents({
    types: ["demo_request_updated"],
    onEvent: () => router.refresh(),
  });

  useEffect(() => {
    const timer = window.setInterval(() => router.refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [router]);

  return null;
}
