import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

const PROTECTED_PREFIXES = ["/dashboard", "/onboarding", "/admin"];

function isProtectedPath(pathname: string) {
  if (pathname === "/admin/login" || pathname === "/admin/login/") return false;
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function safeNext(pathname: string, search: string) {
  const value = `${pathname}${search}`;
  return value.startsWith("/") && !value.startsWith("//") ? value : "/onboarding/";
}

/**
 * Next 16 proxy: refresh the Supabase cookie session before protected routes
 * render. Data authorization still uses auth.getUser() and Postgres RLS.
 */
export async function proxy(request: NextRequest) {
  const { url, key } = getSupabasePublicConfig();
  if (!url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() { return request.cookies.getAll(); },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getClaims performs the current SSR cookie refresh/check operation. Pages
  // and API routes call getUser() for an authenticated identity before data.
  const { data } = await supabase.auth.getClaims();
  if (isProtectedPath(request.nextUrl.pathname) && !data?.claims?.sub) {
    const login = new URL("/login/", request.url);
    login.searchParams.set("next", safeNext(request.nextUrl.pathname, request.nextUrl.search));
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|images/).*)"],
};
