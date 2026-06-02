import path from "node:path";
import { mkdir, readFile, rmdir, stat, unlink } from "node:fs/promises";
import { createWriteStream } from "node:fs";

import sharp from "sharp";

import type { ProviderImage } from "@/lib/providers/types";
import { getLocalStorageDir } from "@/lib/env";
import type { GenerationAsset, GenerationJob } from "@/lib/db/types";
import { createGenerationAsset } from "@/lib/db/generations";

export const PROMPT_TEMPLATE_COVER_MAX_BYTES = 10 * 1024 * 1024;
export const PROMPT_TEMPLATE_COVER_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const THUMBNAIL_MAX_EDGE = 640;
const THUMBNAIL_QUALITY = 72;
const THUMBNAIL_MIME_TYPE = "image/webp";

export function extensionFromMimeType(mimeType: string): string {
  if (mimeType.includes("jpeg") || mimeType.includes("jpg")) {
    return "jpg";
  }

  if (mimeType.includes("webp")) {
    return "webp";
  }

  return "png";
}

async function writeBufferToStorage(storagePath: string, bytes: Buffer) {
  const filePath = resolveStoragePath(storagePath);

  await mkdir(path.dirname(filePath), { recursive: true });
  await new Promise<void>((resolve, reject) => {
    const stream = createWriteStream(filePath);

    stream.on("error", reject);
    stream.on("finish", resolve);
    stream.end(bytes);
  });
}

async function createThumbnailBytes(bytes: Buffer) {
  return sharp(bytes, { failOn: "none" })
    .rotate()
    .resize({
      width: THUMBNAIL_MAX_EDGE,
      height: THUMBNAIL_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true
    })
    .webp({ quality: THUMBNAIL_QUALITY })
    .toBuffer();
}

async function writeThumbnailToStorage(sourceBytes: Buffer, thumbnailStoragePath: string) {
  const thumbnailBytes = await createThumbnailBytes(sourceBytes);
  await writeBufferToStorage(thumbnailStoragePath, thumbnailBytes);
}

export function getLocalStorageRoot(): string {
  const configuredPath = getLocalStorageDir();
  return path.isAbsolute(configuredPath)
    ? path.resolve(configuredPath)
    : path.resolve(/*turbopackIgnore: true*/ process.cwd(), configuredPath);
}

export function resolveStoragePath(storagePath: string, root = getLocalStorageRoot()): string {
  const resolvedRoot = path.resolve(root);
  const resolvedPath = path.resolve(resolvedRoot, storagePath);

  if (resolvedPath !== resolvedRoot && !resolvedPath.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new Error("INVALID_STORAGE_PATH");
  }

  return resolvedPath;
}

async function fetchImageBytes(url: string): Promise<Buffer> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);

  try {
    const response = await fetch(url, { signal: controller.signal });

    if (!response.ok) {
      throw new Error(`Failed to fetch generated image: ${response.status}`);
    }

    return Buffer.from(await response.arrayBuffer());
  } finally {
    clearTimeout(timeout);
  }
}

export async function providerImageToBytes(image: ProviderImage): Promise<Buffer> {
  if (image.b64Json) {
    return Buffer.from(image.b64Json, "base64");
  }

  if (image.url) {
    return fetchImageBytes(image.url);
  }

  throw new Error("Provider image did not include url or base64 data.");
}

export async function uploadProviderImages(params: {
  userId: string;
  jobId: string;
  prompt: string;
  images: ProviderImage[];
}) {
  const assets = [];

  for (const [index, image] of params.images.entries()) {
    const bytes = await providerImageToBytes(image);
    const extension = extensionFromMimeType(image.mimeType);
    const storagePath = `${params.userId}/${params.jobId}/${index + 1}.${extension}`;

    await writeBufferToStorage(storagePath, bytes);
    await writeThumbnailToStorage(bytes, getThumbnailStoragePath(storagePath)).catch((error) => {
      console.error("Failed to create generation thumbnail", error);
    });

    assets.push(
      await createGenerationAsset({
        jobId: params.jobId,
        userId: params.userId,
        storagePath,
        mimeType: image.mimeType,
        mediaType: "image",
        width: image.width,
        height: image.height,
        prompt: params.prompt
      })
    );
  }

  return assets;
}

export async function getStoredFileInfo(storagePath: string) {
  const filePath = resolveStoragePath(storagePath);
  const fileStat = await stat(filePath);

  return {
    filePath,
    size: fileStat.size
  };
}

export function getThumbnailStoragePath(storagePath: string) {
  const parsedPath = path.parse(storagePath);
  return path.posix.join(parsedPath.dir.split(path.sep).join(path.posix.sep), "thumbnails", `${parsedPath.name}.webp`);
}

export async function getStoredThumbnailFileInfo(storagePath: string) {
  const thumbnailStoragePath = getThumbnailStoragePath(storagePath);

  try {
    return {
      ...(await getStoredFileInfo(thumbnailStoragePath)),
      mimeType: THUMBNAIL_MIME_TYPE
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  const sourceFile = await getStoredFileInfo(storagePath);
  const sourceBytes = await readFile(sourceFile.filePath);

  await writeThumbnailToStorage(sourceBytes, thumbnailStoragePath);

  return {
    ...(await getStoredFileInfo(thumbnailStoragePath)),
    mimeType: THUMBNAIL_MIME_TYPE
  };
}

export async function deleteStoredGenerationAssets(assets: GenerationAsset[]) {
  const parentDirs = new Set<string>();

  for (const asset of assets) {
    const filePath = resolveStoragePath(asset.storage_path);
    const thumbnailFilePath = resolveStoragePath(getThumbnailStoragePath(asset.storage_path));
    parentDirs.add(path.dirname(filePath));
    parentDirs.add(path.dirname(thumbnailFilePath));

    try {
      await unlink(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }

    try {
      await unlink(thumbnailFilePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }

  for (const dir of parentDirs) {
    try {
      await rmdir(dir);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;

      if (code !== "ENOENT" && code !== "ENOTEMPTY") {
        throw error;
      }
    }
  }
}

export function getPromptTemplateCoverStoragePath(templateId: string, mimeType: string) {
  return `prompt-templates/${templateId}/cover.${extensionFromMimeType(mimeType)}`;
}

export async function uploadPromptTemplateCover(params: {
  templateId: string;
  file: File;
}) {
  if (!PROMPT_TEMPLATE_COVER_MIME_TYPES.has(params.file.type)) {
    throw new Error("PROMPT_TEMPLATE_COVER_UNSUPPORTED_TYPE");
  }

  if (params.file.size <= 0 || params.file.size > PROMPT_TEMPLATE_COVER_MAX_BYTES) {
    throw new Error("PROMPT_TEMPLATE_COVER_INVALID_SIZE");
  }

  const storagePath = getPromptTemplateCoverStoragePath(params.templateId, params.file.type);
  const bytes = Buffer.from(await params.file.arrayBuffer());

  await writeBufferToStorage(storagePath, bytes);
  await writeThumbnailToStorage(bytes, getThumbnailStoragePath(storagePath));

  return {
    storagePath,
    mimeType: params.file.type
  };
}

export function getApplicationPromptExampleCoverStoragePath(exampleId: string, mimeType: string) {
  return `application-examples/${exampleId}/cover.${extensionFromMimeType(mimeType)}`;
}

export async function uploadApplicationPromptExampleCover(params: {
  exampleId: string;
  file: File;
}) {
  if (!PROMPT_TEMPLATE_COVER_MIME_TYPES.has(params.file.type)) {
    throw new Error("PROMPT_TEMPLATE_COVER_UNSUPPORTED_TYPE");
  }

  if (params.file.size <= 0 || params.file.size > PROMPT_TEMPLATE_COVER_MAX_BYTES) {
    throw new Error("PROMPT_TEMPLATE_COVER_INVALID_SIZE");
  }

  const storagePath = getApplicationPromptExampleCoverStoragePath(params.exampleId, params.file.type);
  const bytes = Buffer.from(await params.file.arrayBuffer());

  await writeBufferToStorage(storagePath, bytes);
  await writeThumbnailToStorage(bytes, getThumbnailStoragePath(storagePath));

  return {
    storagePath,
    mimeType: params.file.type
  };
}

export async function deleteStoredPromptTemplateCover(storagePath?: string | null) {
  if (!storagePath) {
    return;
  }

  const filePath = resolveStoragePath(storagePath);
  const thumbnailFilePath = resolveStoragePath(getThumbnailStoragePath(storagePath));

  try {
    await unlink(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  try {
    await unlink(thumbnailFilePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  for (const dir of [path.dirname(thumbnailFilePath), path.dirname(filePath)]) {
    try {
      await rmdir(dir);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;

      if (code !== "ENOENT" && code !== "ENOTEMPTY") {
        throw error;
      }
    }
  }
}

export async function deleteStoredApplicationPromptExampleCover(storagePath?: string | null) {
  return deleteStoredPromptTemplateCover(storagePath);
}

function dedupeGenerationAssets(assets: GenerationAsset[]): GenerationAsset[] {
  const seen = new Set<string>();

  return assets.filter((asset) => {
    const key = `${asset.job_id}:${asset.storage_path}`;

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

export function attachSignedUrls<T extends GenerationJob>(jobs: T[]): T[] {
  return jobs.map((job) => ({
    ...job,
    generation_assets: dedupeGenerationAssets(job.generation_assets ?? []).map((asset) => ({
      ...asset,
      signed_url: `/api/assets/${asset.id}`,
      thumbnail_url: asset.media_type === "image" ? `/api/assets/${asset.id}?variant=thumbnail` : null
    }))
  }));
}
