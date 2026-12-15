import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { jsonError } from "@/lib/http";
import { getPublicProducts } from "@/lib/server/storefront";

type QueryResponse = { data: unknown; error: unknown };
type QueryBuilder = {
  select: (...args: unknown[]) => QueryBuilder;
  eq: (...args: unknown[]) => QueryBuilder;
  in: (...args: unknown[]) => QueryBuilder;
  is: (...args: unknown[]) => QueryBuilder;
  order: (...args: unknown[]) => QueryBuilder;
  then: <TResult1 = QueryResponse, TResult2 = never>(
    onfulfilled?: ((value: QueryResponse) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) => Promise<TResult1 | TResult2>;
};

function queryResult<T>(data: T, error: unknown = null): QueryBuilder {
  const builder = {} as QueryBuilder;
  builder.select = () => builder;
  builder.eq = () => builder;
  builder.in = () => builder;
  builder.is = () => builder;
  builder.order = () => builder;
  builder.then = <TResult1 = QueryResponse, TResult2 = never>(
    resolve?: ((value: QueryResponse) => TResult1 | PromiseLike<TResult1>) | null,
    reject?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) => Promise.resolve({ data, error }).then(resolve, reject) as Promise<TResult1 | TResult2>;
  return builder;
}

describe("production recovery and public media boundaries", () => {
  it("returns a correlation id without leaking provider details in API errors", async () => {
    const response = jsonError("Something failed.", 503, "dependency_unavailable");
    const payload = await response.json();
    expect(response.headers.get("x-request-id")).toMatch(/^[A-Za-z0-9._:-]+$/);
    expect(payload.error).toMatchObject({ code: "dependency_unavailable", message: "Something failed." });
    expect(payload.error.request_id).toBe(response.headers.get("x-request-id"));
    expect(JSON.stringify(payload)).not.toContain("service_role");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("includes only eligible image metadata and a same-origin delivery URL", async () => {
    const calls: string[] = [];
    const supabase = {
      from(table: string) {
        calls.push(`from:${table}`);
        if (table === "products") return queryResult([{ id: "product-1", name: "Tote", slug: "tote", description: null, product_type: "physical", base_price_paise: 10000, compare_at_price_paise: null, inventory_tracking: false, available: true, category_id: null }]);
        if (table === "product_variants") return queryResult([{ id: "variant-1", product_id: "product-1", sku: null, price_paise: 10000, compare_at_price_paise: null, stock: 4, available: true, is_active: true, is_default: true, image_id: "private-image-id" }]);
        throw new Error(`unexpected table ${table}`);
      },
      rpc(name: string, args: Record<string, unknown>) {
        calls.push(`rpc:${name}`);
        expect(args.target_product_ids).toEqual(["product-1"]);
        return Promise.resolve({ data: [{ id: "image-1", product_id: "product-1", sort_order: 0, is_primary: true, media_type: "image", mime_type: "image/png", width: 1200, height: 800 }], error: null });
      },
    };

    const [product] = await getPublicProducts(supabase as never, "store-1");
    expect(product.images).toEqual([expect.objectContaining({ id: "image-1", image_url: "/api/storefront/images/image-1/", media_url: "/api/storefront/media/image-1/" })]);
    expect(product.images[0]).not.toHaveProperty("storage_path");
    expect(product.variants[0]).not.toHaveProperty("stock");
    expect(product.variants[0]).not.toHaveProperty("image_id");
    expect(calls).toContain("rpc:get_public_product_images");
  });

  it("accepts a caller correlation id only within a safe bounded format", () => {
    const request = new NextRequest("https://beevo.test/api/storefront/images/image-1/", { headers: { "x-request-id": "e2e-image-123" } });
    const response = jsonError("Image not found.", 404, "image_not_found", undefined, request.headers.get("x-request-id") ?? undefined);
    expect(response.headers.get("x-request-id")).toBe("e2e-image-123");
  });
});
