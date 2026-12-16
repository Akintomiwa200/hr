import type { NextRequest } from "next/server";
import type { IntegrationProvider } from "@/lib/integrations/types";
import { getRequestOrigin, resolveAppUrl } from "@/lib/app-url";

export const GOOGLE_OAUTH_CALLBACK_PATH = "/api/google/callback";
/** Alternate callback registered in some Google Cloud Console setups. */
export const GOOGLE_OAUTH_CALLBACK_PATH_LEGACY = "/api/auth/callback/google";
export const ZOHO_OAUTH_CALLBACK_PATH = "/api/integrations/zoho/callback";

export type OAuthRedirectContext = {
  request?: NextRequest;
  origin?: string;
};

function trimSlash(value: string) {
  return value.replace(/\/$/, "");
}

function oauthOrigin(ctx?: OAuthRedirectContext) {
  if (ctx?.origin) return trimSlash(ctx.origin);
  if (ctx?.request) return resolveAppUrl({ request: ctx.request });
  return resolveAppUrl();
}

function resolveRedirectUri(
  envValue: string | undefined,
  fallbackPath: string,
  ctx?: OAuthRedirectContext,
  useRequestOrigin = false
) {
  const explicit = envValue?.trim();
  const contextOrigin = ctx?.origin ? trimSlash(ctx.origin) : null;
  const requestOrigin = ctx?.request ? getRequestOrigin(ctx.request) : null;
  const liveOrigin =
    contextOrigin ??
    (useRequestOrigin ? requestOrigin : null) ??
    oauthOrigin(ctx);

  if (explicit) {
    if (/\/api\//i.test(explicit)) {
      try {
        const parsed = new URL(explicit.includes("://") ? explicit : `http://${explicit}`);
        // Google must return to the origin the user is actually on. Keeping the
        // request host avoids sending a localhost user to production, or a
        // Vercel user to a stale APP_URL from another host.
        if (useRequestOrigin && (contextOrigin || requestOrigin)) {
          return `${trimSlash(liveOrigin)}${parsed.pathname}${parsed.search}`;
        }
        return `${parsed.protocol}//${parsed.host}${parsed.pathname}${parsed.search}`;
      } catch {
        return trimSlash(explicit);
      }
    }
    if (useRequestOrigin && (contextOrigin || requestOrigin)) {
      return `${trimSlash(liveOrigin)}${fallbackPath}`;
    }
    return `${trimSlash(explicit)}${fallbackPath}`;
  }

  return `${trimSlash(liveOrigin)}${fallbackPath}`;
}

/**
 * Must match Authorized redirect URIs in Google Cloud Console. The request
 * host wins so local and Vercel deployments each use their own callback.
 */
export function getGoogleRedirectUri(ctx?: OAuthRedirectContext) {
  return resolveRedirectUri(
    process.env.GOOGLE_REDIRECT_URI,
    GOOGLE_OAUTH_CALLBACK_PATH,
    ctx,
    true
  );
}

/**
 * Single Zoho redirect URI for every Zoho product (provider is in OAuth state).
 */
export function getZohoRedirectUri(_provider?: IntegrationProvider, ctx?: OAuthRedirectContext) {
  return resolveRedirectUri(process.env.ZOHO_REDIRECT_URI, ZOHO_OAUTH_CALLBACK_PATH, ctx);
}

/** @deprecated Use resolveAppUrl() — kept for older imports. */
export function getOAuthAppOrigin(ctx?: OAuthRedirectContext) {
  return oauthOrigin(ctx);
}
