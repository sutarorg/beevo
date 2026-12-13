import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { jsonError, jsonOk, requireSameOrigin } from "@/lib/http";

export async function POST(request: NextRequest) {
  const csrfError = requireSameOrigin(request);
  if (csrfError) return csrfError;
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();
    if (error) return jsonError("We could not end this session. Try again.", 500, "logout_failed");
    return jsonOk({ ok: true, redirect: "/login/" });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Supabase is not configured")) return jsonError("Authentication is not configured on this environment yet.", 503, "auth_not_configured");
    console.error("logout route failed", error);
    return jsonError("Something went wrong while logging out.", 500, "logout_failed");
  }
}
