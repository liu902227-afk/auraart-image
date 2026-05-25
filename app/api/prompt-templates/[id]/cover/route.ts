import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { findPromptTemplateById } from "@/lib/db/prompt-templates";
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

  const template = await findPromptTemplateById(params.id);

  if (!template || (!template.is_published && !user.isAdmin)) {
    return NextResponse.json({ error: "模板不存在或已下架。" }, { status: 404 });
  }

  try {
    const file = variant === "thumbnail"
      ? await getStoredThumbnailFileInfo(template.cover_storage_path)
      : { ...(await getStoredFileInfo(template.cover_storage_path)), mimeType: template.cover_mime_type };
    const stream = Readable.toWeb(createReadStream(file.filePath)) as ReadableStream;

    return new NextResponse(stream, {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(file.size),
        "Cache-Control": "private, max-age=3600"
      }
    });
  } catch {
    return NextResponse.json({ error: "模板封面文件不存在。" }, { status: 404 });
  }
}
