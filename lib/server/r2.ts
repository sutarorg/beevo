import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
  type GetObjectCommandOutput,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Logical bucket value stored in BEEVO metadata when the object lives in R2.
 * The physical R2 bucket is configured with R2_BUCKET_NAME; keeping this
 * logical value in Postgres lets existing Supabase Storage objects continue to
 * be read during a safe, additive migration.
 */
export const R2_MEDIA_BUCKET = "r2-media" as const;

export type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint: string;
};

function env(name: string) {
  return process.env[name]?.trim() ?? "";
}

export function hasAnyR2Config() {
  return ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"]
    .some((name) => Boolean(env(name)));
}

export function hasR2Config() {
  return ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"]
    .every((name) => Boolean(env(name)));
}

export function getR2Config(): R2Config {
  const accountId = env("R2_ACCOUNT_ID");
  const accessKeyId = env("R2_ACCESS_KEY_ID");
  const secretAccessKey = env("R2_SECRET_ACCESS_KEY");
  const bucketName = env("R2_BUCKET_NAME");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    throw new Error("Cloudflare R2 configuration is incomplete. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET_NAME.");
  }
  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  };
}

let cachedClient: S3Client | null = null;
let cachedEndpoint = "";

function getR2Client() {
  const config = getR2Config();
  if (!cachedClient || cachedEndpoint !== config.endpoint) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
    cachedEndpoint = config.endpoint;
  }
  return { client: cachedClient, config };
}

export async function putR2Object(key: string, body: Uint8Array, contentType: string) {
  const { client, config } = getR2Client();
  await client.send(new PutObjectCommand({
    Bucket: config.bucketName,
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: contentType.startsWith("image/") ? "public, max-age=31536000, immutable" : undefined,
  }));
}

export async function deleteR2Object(key: string) {
  const { client, config } = getR2Client();
  await client.send(new DeleteObjectCommand({ Bucket: config.bucketName, Key: key }));
}

export async function signR2Object(key: string, expiresIn = 3600) {
  const { client, config } = getR2Client();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: config.bucketName, Key: key }), { expiresIn });
}

export async function getR2Object(key: string): Promise<GetObjectCommandOutput> {
  const { client, config } = getR2Client();
  return client.send(new GetObjectCommand({ Bucket: config.bucketName, Key: key }));
}
