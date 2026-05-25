import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { deletePromptTemplate, findPromptTemplateById, updatePromptTemplate } from "@/lib/db/prompt-templates";
import { adminPromptTemplateSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";
import { deleteStoredPromptTemplateCover, uploadPromptTemplateCover } from "@/lib/storage";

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

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let uploadedCover: Awaited<ReturnType<typeof uploadPromptTemplateCover>> | null = null;

  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const { id } = await params;
    const existing = await findPromptTemplateById(id);

    if (!existing) {
      return NextResponse.json({ error: "模板不存在或已下架。" }, { status: 404 });
    }

    const formData = await request.formData();
    const body = adminPromptTemplateSchema.parse({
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
      uploadedCover = await uploadPromptTemplateCover({ templateId: id, file: cover });
    }

    const template = await updatePromptTemplate({
      id,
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
      await deleteStoredPromptTemplateCover(existing.cover_storage_path).catch(() => null);
    }

    return NextResponse.json({ template });
  } catch (error) {
    if (uploadedCover) {
      await deleteStoredPromptTemplateCover(uploadedCover.storagePath).catch(() => null);
    }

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
    const template = await deletePromptTemplate({ id, adminId: user.id });

    await deleteStoredPromptTemplateCover(template.cover_storage_path).catch((error) => {
      console.error("Failed to delete prompt template cover", error);
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
