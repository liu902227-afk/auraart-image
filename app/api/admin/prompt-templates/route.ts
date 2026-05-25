import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { createPromptTemplate, listPromptTemplates } from "@/lib/db/prompt-templates";
import { adminPromptTemplateSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";
import { deleteStoredPromptTemplateCover, uploadPromptTemplateCover } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function formValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

function getRequiredCover(formData: FormData) {
  const cover = formData.get("cover");

  if (!(cover instanceof File) || cover.size === 0) {
    throw new Error("PROMPT_TEMPLATE_COVER_REQUIRED");
  }

  return cover;
}

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    return NextResponse.json({ templates: await listPromptTemplates() });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}

export async function POST(request: Request) {
  let uploadedCover: Awaited<ReturnType<typeof uploadPromptTemplateCover>> | null = null;

  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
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
    const templateId = randomUUID();

    uploadedCover = await uploadPromptTemplateCover({
      templateId,
      file: getRequiredCover(formData)
    });

    const template = await createPromptTemplate({
      id: templateId,
      title: body.title,
      category: body.category,
      styleLabel: body.styleLabel,
      tags: body.tags,
      prompt: body.prompt,
      sortOrder: body.sortOrder,
      isPublished: body.isPublished,
      coverStoragePath: uploadedCover.storagePath,
      coverMimeType: uploadedCover.mimeType,
      adminId: user.id
    });

    return NextResponse.json({ template });
  } catch (error) {
    if (uploadedCover) {
      await deleteStoredPromptTemplateCover(uploadedCover.storagePath).catch(() => null);
    }

    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
