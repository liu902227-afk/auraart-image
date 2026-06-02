import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import {
  deleteApplicationPromptExample,
  findApplicationPromptExampleById,
  updateApplicationPromptExample
} from "@/lib/db/application-prompt-examples";
import { adminApplicationPromptExampleSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";
import { deleteStoredApplicationPromptExampleCover, uploadApplicationPromptExampleCover } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function formValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

function getOptionalCover(formData: FormData) {
  const cover = formData.get("cover");

  if (!(cover instanceof File) || cover.size === 0) {
    return null;
  }

  return cover;
}

type RouteParams = {
  id: string;
  exampleId: string;
};

export async function PATCH(request: Request, { params }: { params: Promise<RouteParams> }) {
  let uploadedCover: Awaited<ReturnType<typeof uploadApplicationPromptExampleCover>> | null = null;

  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const { id: applicationId, exampleId } = await params;
    const existing = await findApplicationPromptExampleById(exampleId);

    if (!existing || existing.application_id !== applicationId) {
      return NextResponse.json({ error: "应用示例不存在或已下架。" }, { status: 404 });
    }

    const formData = await request.formData();
    const body = adminApplicationPromptExampleSchema.parse({
      title: formValue(formData, "title"),
      category: formValue(formData, "category"),
      styleLabel: formValue(formData, "styleLabel"),
      tags: formValue(formData, "tags"),
      prompt: formValue(formData, "prompt"),
      sortOrder: formValue(formData, "sortOrder"),
      isPublished: formValue(formData, "isPublished")
    });
    const cover = getOptionalCover(formData);

    if (cover) {
      uploadedCover = await uploadApplicationPromptExampleCover({ exampleId, file: cover });
    }

    const example = await updateApplicationPromptExample({
      id: exampleId,
      applicationId,
      title: body.title,
      category: body.category,
      styleLabel: body.styleLabel,
      tags: body.tags,
      prompt: body.prompt,
      sortOrder: body.sortOrder,
      isPublished: body.isPublished,
      coverStoragePath: uploadedCover?.storagePath,
      coverMimeType: uploadedCover?.mimeType,
      adminId: user.id
    });

    if (uploadedCover && existing.cover_storage_path !== uploadedCover.storagePath) {
      await deleteStoredApplicationPromptExampleCover(existing.cover_storage_path).catch(() => null);
    }

    return NextResponse.json({ example });
  } catch (error) {
    if (uploadedCover) {
      await deleteStoredApplicationPromptExampleCover(uploadedCover.storagePath).catch(() => null);
    }

    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<RouteParams> }) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const { id: applicationId, exampleId } = await params;
    const existing = await findApplicationPromptExampleById(exampleId);

    if (!existing || existing.application_id !== applicationId) {
      return NextResponse.json({ error: "应用示例不存在或已下架。" }, { status: 404 });
    }

    const example = await deleteApplicationPromptExample({ id: exampleId, adminId: user.id });

    await deleteStoredApplicationPromptExampleCover(example.cover_storage_path).catch((error) => {
      console.error("Failed to delete application prompt example cover", error);
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
