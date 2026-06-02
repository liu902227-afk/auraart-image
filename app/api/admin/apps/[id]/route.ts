import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { listApplicationPromptExamples } from "@/lib/db/application-prompt-examples";
import { deleteApplication, updateApplication } from "@/lib/db/applications";
import { adminApplicationSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";
import { deleteStoredApplicationPromptExampleCover } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const { id } = await params;
    const body = adminApplicationSchema.parse(await request.json());
    const application = await updateApplication({
      id,
      name: body.name,
      slug: body.slug,
      description: body.description,
      iconKey: body.iconKey,
      mode: body.mode,
      sortOrder: body.sortOrder,
      isPublished: body.isPublished,
      adminId: user.id
    });

    return NextResponse.json({ application });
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
    const examples = await listApplicationPromptExamples({ applicationId: id });

    for (const example of examples) {
      await deleteStoredApplicationPromptExampleCover(example.cover_storage_path);
    }

    await deleteApplication({ id, adminId: user.id });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
