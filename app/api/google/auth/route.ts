import { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { getGoogleAuthUrl, isGoogleConfigured } from "@/lib/google-calendar";
import { isHr, requireSession } from "@/lib/api-auth";
import { encodeOAuthState, safeOAuthReturnTo } from "@/lib/integrations/providers";

export async function GET(request: NextRequest) {
  const session = await requireSession();
  const returnTo = safeOAuthReturnTo(request.nextUrl.searchParams.get("returnTo"));
  if (!session || !isHr(session)) redirect(returnTo ?? "/recruitment");

  if (!isGoogleConfigured()) {
    redirect(`${returnTo ?? "/recruitment"}?google=not-configured`);
  }

  const state = encodeOAuthState({
    userId: session.id,
    provider: "GOOGLE_WORKSPACE",
    returnTo,
  });
  const url = getGoogleAuthUrl({ request }, state);
  if (!url) redirect(`${returnTo ?? "/recruitment"}?google=error`);
  redirect(url);
}
