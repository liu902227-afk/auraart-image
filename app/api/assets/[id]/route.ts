import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getAssetById } from "@/lib/db/generations";
import { getStoredFileInfo, getStoredThumbnailFileInfo } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const params = await context.params;
  const user = await getCurrentUser();
  const variant = new URL(request.url).searchParams.get("variant");

  if (!user) {
    return NextResponse.json({ error: "请先登录。" }, { status: 401 });
  }

  const asset = await getAssetById(params.id);

  if (!asset || asset.user_id !== user.id) {
    return NextResponse.json({ error: "文件不存在。" }, { status: 404 });
  }

  if (variant === "thumbnail" && asset.media_type !== "image") {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  try {
    const file = variant === "thumbnail"
      ? await getStoredThumbnailFileInfo(asset.storage_path)
      : { ...(await getStoredFileInfo(asset.storage_path)), mimeType: asset.mime_type };
    const stream = Readable.toWeb(createReadStream(file.filePath)) as ReadableStream;

    return new NextResponse(stream, {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(file.size),
        "Cache-Control": "private, max-age=3600"
      }
    });
  } catch {
    return NextResponse.json({ error: "文件不存在。" }, { status: 404 });
  }
}
