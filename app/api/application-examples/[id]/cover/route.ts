import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { findApplicationPromptExampleById, findPublishedApplicationPromptExampleById } from "@/lib/db/application-prompt-examples";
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

  const example = user.isAdmin
    ? await findApplicationPromptExampleById(params.id)
    : await findPublishedApplicationPromptExampleById(params.id);

  if (!example) {
    return NextResponse.json({ error: "应用示例不存在或已下架。" }, { status: 404 });
  }

  try {
    const file = variant === "thumbnail"
      ? await getStoredThumbnailFileInfo(example.cover_storage_path)
      : { ...(await getStoredFileInfo(example.cover_storage_path)), mimeType: example.cover_mime_type };
    const stream = Readable.toWeb(createReadStream(file.filePath)) as ReadableStream;

    return new NextResponse(stream, {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(file.size),
        "Cache-Control": "private, max-age=3600"
      }
    });
  } catch {
    return NextResponse.json({ error: "应用示例封面文件不存在。" }, { status: 404 });
  }
}
