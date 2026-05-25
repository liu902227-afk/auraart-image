import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { deleteGenerationJobForUser, getGenerationJobByIdForUser } from "@/lib/db/generations";
import { getDatabaseErrorMessage } from "@/lib/server-data";
import { attachSignedUrls, deleteStoredGenerationAssets } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "请先登录。" }, { status: 401 });
    }

    const job = await getGenerationJobByIdForUser(params.id, user.id);

    if (!job) {
      return NextResponse.json({ error: "生成任务不存在。" }, { status: 404 });
    }

    if (job.media_type !== "image") {
      return NextResponse.json({ error: "生成任务不存在。" }, { status: 404 });
    }

    const [signedJob] = attachSignedUrls([job]);

    return NextResponse.json({ job: signedJob });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 404 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "请先登录。" }, { status: 401 });
    }

    const deletedJob = await deleteGenerationJobForUser(params.id, user.id);

    if (!deletedJob) {
      return NextResponse.json({ error: "生成任务不存在。" }, { status: 404 });
    }

    await deleteStoredGenerationAssets(deletedJob.generation_assets ?? []).catch((error) => {
      console.error("Failed to delete stored generation assets", error);
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
