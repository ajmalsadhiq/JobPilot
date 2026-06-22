import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

import {
  ACCESS_COOKIE,
  CODE_VERIFIER_COOKIE,
  CSRF_COOKIE,
  OAUTH_NEXT_COOKIE,
  REFRESH_COOKIE,
} from "@/lib/auth-cookies";
import { getLoginUrl, shouldUseSecureCookies } from "@/lib/auth";
import { createInsforgeServer } from "@/lib/insforge-server";

type AuthTokens = {
  accessToken: string;
  refreshToken?: string;
  csrfToken?: string | null;
};

type ProfileCompletionRow = {
  is_complete?: unknown;
};

function getSafeRedirectPath(value: string | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/dashboard";
  }

  return value;
}

function isProfileCompletionRow(value: unknown): value is ProfileCompletionRow {
  return value !== null && typeof value === "object";
}

function getRequestAppUrl(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost ?? request.headers.get("host");

  if (!host) {
    return request.nextUrl.origin;
  }

  const forwardedProto = request.headers.get("x-forwarded-proto");
  const isDev = process.env.NODE_ENV === "development";
  const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1") || isDev;
  const protocol = forwardedProto ?? (isLocal ? "http" : "https");

  const normalizedHost = (isDev || !host.startsWith("127.0.0.1"))
    ? host
    : host.replace("127.0.0.1", "localhost");

  return `${protocol}://${normalizedHost}`;
}

async function createAuthenticatedRedirect(
  request: NextRequest,
  redirectPath: string,
  tokens: AuthTokens,
): Promise<NextResponse> {
  const appUrl = getRequestAppUrl(request);
  const response = NextResponse.redirect(new URL(redirectPath, appUrl));
  const secure = shouldUseSecureCookies(appUrl);

  console.log("[api/auth/callback createAuthenticatedRedirect] redirectPath:", redirectPath, "appUrl:", appUrl, "secure:", secure);

  const accessCookieOptions = {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 15,
  };
  const refreshCookieOptions = {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  };

  const cookieStore = await cookies();
  cookieStore.set(ACCESS_COOKIE, tokens.accessToken, accessCookieOptions);
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, accessCookieOptions);

  if (tokens.refreshToken) {
    cookieStore.set(REFRESH_COOKIE, tokens.refreshToken, refreshCookieOptions);
    response.cookies.set(
      REFRESH_COOKIE,
      tokens.refreshToken,
      refreshCookieOptions,
    );
  }

  if (tokens.csrfToken) {
    cookieStore.set(CSRF_COOKIE, tokens.csrfToken, refreshCookieOptions);
    response.cookies.set(CSRF_COOKIE, tokens.csrfToken, refreshCookieOptions);
  }

  cookieStore.delete(CODE_VERIFIER_COOKIE);
  cookieStore.delete(OAUTH_NEXT_COOKIE);
  response.cookies.delete(CODE_VERIFIER_COOKIE);
  response.cookies.delete(OAUTH_NEXT_COOKIE);
  return response;
}

async function getSmartRedirectPath(
  accessToken: string,
  nextPath: string | undefined,
): Promise<string> {
  try {
    const insforge = createInsforgeServer(accessToken);
    const userResult = await insforge.auth.getCurrentUser();

    if (userResult.error || !userResult.data.user) {
      console.error("[api/auth/callback]", userResult.error);
      return "/profile";
    }

    const profileResult = await insforge.database
      .from("profiles")
      .select("is_complete")
      .eq("id", userResult.data.user.id)
      .maybeSingle();

    if (profileResult.error) {
      console.error("[api/auth/callback]", profileResult.error);
      return "/profile";
    }

    const profile = isProfileCompletionRow(profileResult.data)
      ? profileResult.data
      : null;

    if (profile?.is_complete !== true) {
      return "/profile";
    }

    return getSafeRedirectPath(nextPath);
  } catch (error) {
    console.error("[api/auth/callback]", error);
    return "/profile";
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const code = request.nextUrl.searchParams.get("insforge_code");
    const callbackError = request.nextUrl.searchParams.get("error");
    const appUrl = getRequestAppUrl(request);
    console.log("[api/auth/callback GET] incoming request:", {
      search: request.nextUrl.search,
      code,
      callbackError,
      cookies: request.cookies.getAll().map(c => c.name),
      appUrl,
    });

    if (callbackError || !code) {
      return NextResponse.redirect(
        new URL(getLoginUrl(callbackError ?? "oauth_failed"), appUrl),
      );
    }

    const codeVerifier = request.cookies.get(CODE_VERIFIER_COOKIE)?.value;

    if (!codeVerifier) {
      return NextResponse.redirect(
        new URL(getLoginUrl("missing_verifier"), appUrl),
      );
    }

    const insforge = createInsforgeServer();
    const { data, error } = await insforge.auth.exchangeOAuthCode(
      code,
      codeVerifier,
    );

    if (error || !data?.accessToken) {
      console.error("[api/auth/callback]", error);
      return NextResponse.redirect(
        new URL(getLoginUrl("exchange_failed"), appUrl),
      );
    }

    const nextPath = request.cookies.get(OAUTH_NEXT_COOKIE)?.value;
    const redirectPath = await getSmartRedirectPath(
      data.accessToken,
      nextPath,
    );

    return await createAuthenticatedRedirect(request, redirectPath, {
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      csrfToken: data.csrfToken,
    });
  } catch (error) {
    console.error("[api/auth/callback]", error);
    const appUrl = getRequestAppUrl(request);
    return NextResponse.redirect(
      new URL(getLoginUrl("callback_failed"), appUrl),
    );
  }
}
