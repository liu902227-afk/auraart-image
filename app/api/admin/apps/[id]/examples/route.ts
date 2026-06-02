import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { createApplicationPromptExample, listApplicationPromptExamples } from "@/lib/db/application-prompt-examples";
import { adminApplicationPromptExampleSchema } from "@/lib/schema";
import { getDatabaseErrorMessage } from "@/lib/server-data";
import { deleteStoredApplicationPromptExampleCover, uploadApplicationPromptExampleCover } from "@/lib/storage";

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

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const { id } = await params;
    return NextResponse.json({ examples: await listApplicationPromptExamples({ applicationId: id }) });
  } catch (error) {
    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let uploadedCover: Awaited<ReturnType<typeof uploadApplicationPromptExampleCover>> | null = null;

  try {
    const user = await getCurrentUser();

    if (!user?.isAdmin) {
      return NextResponse.json({ error: "没有管理员权限。" }, { status: 403 });
    }

    const { id: applicationId } = await params;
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
    const exampleId = randomUUID();

    uploadedCover = await uploadApplicationPromptExampleCover({
      exampleId,
      file: getRequiredCover(formData)
    });

    const example = await createApplicationPromptExample({
      id: exampleId,
      applicationId,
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

    return NextResponse.json({ example });
  } catch (error) {
    if (uploadedCover) {
      await deleteStoredApplicationPromptExampleCover(uploadedCover.storagePath).catch(() => null);
    }

    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
