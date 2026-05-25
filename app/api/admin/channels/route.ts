import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import { getCurrentUser } from "@/lib/auth";
import { listGenerationChannels, upsertGenerationChannel } from "@/lib/db/models";
import { adminChannelSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function channelIdFromName(name: string) {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${(slug || "channel").slice(0, 100)}-${randomUUID().slice(0, 8)}`;
}

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    return NextResponse.json({ channels: await listGenerationChannels() });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const body = adminChannelSchema.parse(await request.json());
    const channel = await upsertGenerationChannel({
      id: body.id ?? channelIdFromName(body.displayName),
      displayName: body.displayName,
      textToImageUrl: body.textToImageUrl,
      imageEditUrl: body.imageEditUrl,
      textToVideoUrl: null,
      imageToVideoUrl: null,
      apiKey: body.apiKey,
      isEnabled: body.isEnabled,
      adminId: user.id
    });

    return NextResponse.json({ channel });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
