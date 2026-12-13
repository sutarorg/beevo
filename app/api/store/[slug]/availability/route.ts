import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigError, jsonError, jsonOk } from "@/lib/http";

type Props = { params: Promise<{ slug: string }> };
const PUBLIC_STATES = new Set(["published", "unpublished", "paused", "subscription_expired", "suspended", "setup_incomplete", "not_found"]);

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: Props) {
  try {
    const { slug } = await params;
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_public_store_state", { p_store_slug: slug });
    if (error) return jsonError("We could not check that store.", 500, "store_state_failed");
    const state = Array.isArray(data) ? data[0] : data;
    return jsonOk({ state: PUBLIC_STATES.has(state) ? state : "not_found" });
  } catch (error) {
    if (isSupabaseConfigError(error)) return jsonError("Store availability is not configured on this environment yet.", 503, "store_state_not_configured");
    console.error("public store state failed", error);
    return jsonError("We could not check that store.", 500, "store_state_failed");
  }
}
