import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import { getCurrentUser } from "@/lib/auth";
import { listGenerationModels, upsertGenerationModel } from "@/lib/db/models";
import { adminModelSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function modelIdFromName(name: string) {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${(slug || "model").slice(0, 68)}-${randomUUID().slice(0, 8)}`;
}

const defaultModelSettings = {
  aspectRatio: "1:1",
  quality: "medium",
  resolution: "1K",
  outputFormat: "png",
  n: 1
} as const;

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    return NextResponse.json({ models: await listGenerationModels() });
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

    const body = adminModelSchema.parse(await request.json());
    const model = await upsertGenerationModel({
      id: body.id ?? modelIdFromName(body.apiModelName),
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
