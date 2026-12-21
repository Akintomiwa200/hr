import { notFound } from "next/navigation";
import { renderCreditsPage } from "@/lib/platform-credits-page";

export const dynamic = "force-dynamic";

export default async function CreditsSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section === "discounts") return renderCreditsPage("discounts");
  if (section === "balances" || section === "credits") return renderCreditsPage("credits");
  if (section !== "cards" && section !== "payments") notFound();
  return renderCreditsPage(section);
}
