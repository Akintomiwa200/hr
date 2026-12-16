import { PageHeader } from "@/components/ui";
import { PageLiveRefresh } from "@/components/dashboard/page-live-refresh";
import { DemoRequestInbox } from "@/components/admin/demo-request-inbox";
import { requirePlatformAdmin } from "@/lib/platform-control";

export default async function DemoRequestsPage() {
  await requirePlatformAdmin();

  return (
    <div className="w-full space-y-5">
      <PageLiveRefresh types={["demo_request_updated"]} />
      <PageHeader title="Request Portal" description="Read every demo request, pick a one-hour slot, and send a personal invitation. Google Meet details are handled automatically." />
      <DemoRequestInbox />
    </div>
  );
}
