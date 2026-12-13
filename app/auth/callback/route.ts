import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNextPath(request.nextUrl.searchParams.get("next"), "/onboarding/");
  const origin = request.nextUrl.origin;
  if (!code) return NextResponse.redirect(new URL(`/verify-email/?error=missing_code`, origin));

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("auth callback exchange failed", error.message);
      return NextResponse.redirect(new URL(`/verify-email/?error=invalid_or_expired`, origin));
    }
    return NextResponse.redirect(new URL(next, origin));
  } catch (error) {
    console.error("auth callback failed", error);
    return NextResponse.redirect(new URL(`/verify-email/?error=auth_not_configured`, origin));
  }
}
