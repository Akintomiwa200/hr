import type { IntegrationProvider } from "@/lib/integrations/types";

const SLUG_TO_PROVIDER: Record<string, IntegrationProvider> = {
  "google-workspace": "GOOGLE_WORKSPACE",
  "zoho-people": "ZOHO_PEOPLE",
  "zoho-recruit": "ZOHO_RECRUIT",
  "zoho-books": "ZOHO_BOOKS",
  "zoho-sign": "ZOHO_SIGN",
  "zoho-mail": "ZOHO_MAIL",
  "microsoft-365": "MICROSOFT_365",
  bamboohr: "BAMBOOHR",
  quickbooks: "QUICKBOOKS",
  "custom-webhook": "CUSTOM_WEBHOOK",
};

export function providerToSlug(provider: IntegrationProvider) {
  return provider.toLowerCase().replace(/_/g, "-");
}

export function slugToProvider(slug: string): IntegrationProvider | null {
  return SLUG_TO_PROVIDER[slug] ?? null;
}

type OAuthState = {
  userId: string;
  companyId?: string | null;
  provider?: IntegrationProvider;
  returnTo?: string | null;
};

/** Only allow internal absolute paths as post-OAuth destinations. */
export function safeOAuthReturnTo(value?: string | null) {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  return trimmed;
}

export function encodeOAuthState(input: OAuthState) {
  return Buffer.from(JSON.stringify(input)).toString("base64url");
}

export function decodeOAuthState(state: string): OAuthState | null {
  try {
    return JSON.parse(Buffer.from(state, "base64url").toString("utf8")) as OAuthState;
  } catch {
    return null;
  }
}
