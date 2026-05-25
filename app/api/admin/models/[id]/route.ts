import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { deleteGenerationModel, upsertGenerationModel } from "@/lib/db/models";
import { adminModelSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const defaultModelSettings = {
  aspectRatio: "1:1",
  quality: "medium",
  resolution: "1K",
  outputFormat: "png",
  n: 1
} as const;

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const { id } = await params;
    const body = adminModelSchema.parse({ ...(await request.json()), id });
    const model = await upsertGenerationModel({
      id,
      displayName: body.displayName,
      apiModelName: body.apiModelName,
      modelType: "image",
      pricing: body.pricing,
      editPricing: body.editPricing,
      defaults: body.defaults ?? defaultModelSettings,
      channelIds: body.channelIds,
      isEnabled: body.isEnabled,
      adminId: user.id
    });

    return NextResponse.json({ model });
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
    await deleteGenerationModel({ id, adminId: user.id });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
