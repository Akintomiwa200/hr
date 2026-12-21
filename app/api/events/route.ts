import { getSession } from "@/lib/auth";
import { eventBus, type RealtimeEvent } from "@/lib/events";
import { isRestrictedPlatformStaff } from "@/lib/platform-api-access";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  let unsubscribe: (() => void) | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let closed = false;

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();

      const send = (event: RealtimeEvent) => {
        if (closed) return;

        // Restricted staff receive a refresh signal without tenant event payloads.
        if (isRestrictedPlatformStaff(session)) {
          event = { type: "dashboard_updated", data: event.data?.connected ? { connected: true } : undefined, timestamp: event.timestamp };
        }

        // Targeted events (chat) carry a recipient list. Never deliver them to
        // another user's stream, and never expose the audience to the browser.
        const audience = event.data?.userIds;
        if (Array.isArray(audience)) {
          if (!audience.includes(session.id)) return;
          const data = { ...event.data };
          delete data.userIds;
          event = { ...event, data };
        }

        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
          );
        } catch {
          closed = true;
          unsubscribe?.();
          if (heartbeat) clearInterval(heartbeat);
        }
      };

      send({
        type: "dashboard_updated",
        data: { connected: true },
        timestamp: Date.now(),
      });

      unsubscribe = eventBus.subscribe(send);

      heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": heartbeat\n\n"));
        } catch {
          closed = true;
          unsubscribe?.();
          if (heartbeat) clearInterval(heartbeat);
        }
      }, 25000);
    },
    cancel() {
      closed = true;
      unsubscribe?.();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
