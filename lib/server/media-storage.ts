import "server-only";

import { Readable } from "node:stream";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  deleteR2Object,
  getR2Object,
  hasAnyR2Config,
  hasR2Config,
  putR2Object,
  R2_MEDIA_BUCKET,
  signR2Object,
} from "@/lib/server/r2";

export { R2_MEDIA_BUCKET };

export type LegacyMediaBucket = "store-assets" | "product-media" | "digital-assets" | "profile-assets";
export type MediaBucket = LegacyMediaBucket | typeof R2_MEDIA_BUCKET;

type MediaBody = Blob | AsyncIterable<Uint8Array>;

/** New uploads use R2 when its server-only configuration is complete. */
export function uploadBucket(fallbackBucket: LegacyMediaBucket): MediaBucket {
  if (hasAnyR2Config() && !hasR2Config()) {
    throw new Error("Cloudflare R2 configuration is incomplete.");
  }
  return hasR2Config() ? R2_MEDIA_BUCKET : fallbackBucket;
}

export function isR2Bucket(bucket: string): bucket is typeof R2_MEDIA_BUCKET {
  return bucket === R2_MEDIA_BUCKET;
}

export async function uploadMedia(
  supabase: SupabaseClient,
  bucket: MediaBucket,
  path: string,
  bytes: Uint8Array,
  contentType: string,
) {
  if (isR2Bucket(bucket)) {
    await putR2Object(path, bytes, contentType);
    return;
  }
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, {
    contentType,
    upsert: false,
  });
  if (error) throw error;
}

export async function removeMedia(supabase: SupabaseClient, bucket: string, path: string) {
  if (isR2Bucket(bucket)) {
    await deleteR2Object(path);
    return;
  }
  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error) throw error;
}

export async function createSignedMediaUrl(supabase: SupabaseClient, bucket: string, path: string, expiresIn = 3600) {
  if (isR2Bucket(bucket)) return signR2Object(path, expiresIn);
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data?.signedUrl ?? null;
}

export async function readMedia(supabase: SupabaseClient, bucket: string, path: string) {
  if (isR2Bucket(bucket)) {
    const object = await getR2Object(path);
    if (!object.Body) throw new Error("The R2 object has no response body.");
    return {
      body: object.Body as MediaBody,
      contentType: object.ContentType ?? null,
      contentLength: object.ContentLength ?? null,
      etag: object.ETag ?? null,
    };
  }
  const { data, error } = await supabase.storage.from(bucket).download(path);
  if (error || !data) throw error ?? new Error("The Storage object was not found.");
  return {
    body: data as MediaBody,
    contentType: data.type || null,
    contentLength: data.size || null,
    etag: null,
  };
}

/** Convert either a Supabase Blob or an R2 async body into a Web Response stream. */
export function mediaBodyStream(body: MediaBody) {
  if (body instanceof Blob) return body.stream();
  return Readable.toWeb(Readable.from(body)) as unknown as ReadableStream<Uint8Array>;
}
