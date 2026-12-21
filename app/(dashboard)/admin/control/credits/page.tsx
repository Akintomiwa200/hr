import { renderCreditsPage } from "@/lib/platform-credits-page";

export const dynamic = "force-dynamic";

export default async function CreditsPage() {
  return renderCreditsPage("offers");
}
