export const PRODUCT_TYPES = ["physical", "digital", "hybrid"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];
export const PRODUCT_STATUSES = ["draft", "published", "archived"] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];
export const CATEGORY_STATUSES = ["draft", "published", "archived"] as const;
export type CategoryStatus = (typeof CATEGORY_STATUSES)[number];
export const OPTION_FIELD_TYPES = ["text", "textarea", "number", "select"] as const;
export type OptionFieldType = (typeof OPTION_FIELD_TYPES)[number];

export type OptionInput = { name: string; values: string[] };
export type AttributeInput = { key: string; value: string; isPublic?: boolean };
export type ProductInput = {
  name: string;
  slug?: string;
  description?: string;
  productType: ProductType;
  categoryId?: string | null;
  basePricePaise: number;
  compareAtPricePaise?: number | null;
  sku?: string | null;
  inventoryTracking: boolean;
  available: boolean;
  options?: OptionInput[];
  attributes?: AttributeInput[];
};

// PostgreSQL integer columns cap authoritative money below 2^31; keep a
// business bound beneath that storage limit.
export const MAX_PRODUCT_PRICE_PAISE = 2_000_000_000;
export const MAX_STOCK = 1_000_000_000;
export const MAX_VARIANTS = 256;
export const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
export const MAX_PRODUCT_IMAGES = 20;
export const MAX_DIGITAL_ASSET_BYTES = 50 * 1024 * 1024;
// Video assets are kept bounded for the server upload path. Larger media can
// be added through a future multipart/presigned-upload flow without changing
// the metadata model.
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
