import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { deleteGenerationChannel, upsertGenerationChannel } from "@/lib/db/models";
import { adminChannelSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const { id } = await params;
    const body = adminChannelSchema.parse({ ...(await request.json()), id });
    const channel = await upsertGenerationChannel({
      id,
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

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const { id } = await params;
    await deleteGenerationChannel({ id, adminId: user.id });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
