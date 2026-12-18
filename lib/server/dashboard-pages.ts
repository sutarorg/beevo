import "server-only";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";

export async function guardActiveSeller(path: string) {
  return requireActiveSellerWorkspace(path);
}
