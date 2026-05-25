import { NextResponse } from "next/server";
import { after } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { createGenerationJob, updateGenerationJob } from "@/lib/db/generations";
import { refundBalance, spendBalance } from "@/lib/db/wallet";
import { estimatePriceCentsFromMatrix, normalizePricingMatrix } from "@/lib/models";
import { getImageProviderForEdit, selectImageEditChannel } from "@/lib/providers";
import { editGenerationSchema, type EditImageInput } from "@/lib/schema";
import { getDatabaseErrorMessage, getEnabledModel, ensureProfileForUser, ensureSavedWorkCapacity } from "@/lib/server-data";
import { attachSignedUrls, uploadProviderImages } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_EDIT_SOURCE_IMAGES = 3;

function formValue(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

async function getUploadedImages(formData: FormData) {
  const imageValues = formData.getAll("images");
  const values = imageValues.length > 0 ? imageValues : formData.getAll("image");

  if (values.length === 0 || values.some((value) => !(value instanceof File))) {
    throw new Error("IMAGE_EDIT_SOURCE_REQUIRED");
  }

  if (values.length > MAX_EDIT_SOURCE_IMAGES) {
    throw new Error("IMAGE_EDIT_TOO_MANY_SOURCES");
  }

  return Promise.all(
    values.map(async (file) => {
      if (!(file instanceof File)) {
        throw new Error("IMAGE_EDIT_SOURCE_REQUIRED");
      }

      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        throw new Error("IMAGE_EDIT_UNSUPPORTED_TYPE");
      }

      if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
        throw new Error("IMAGE_EDIT_INVALID_SIZE");
      }

      return {
        bytes: new Uint8Array(await file.arrayBuffer()),
        mimeType: file.type,
        fileName: file.name || undefined
      };
    })
  );
}

async function completeImageEditJob(params: {
  userId: string;
  jobId: string;
  prompt: string;
  estimatedCostCents: number;
  providerInput: EditImageInput;
  channel: NonNullable<ReturnType<typeof selectImageEditChannel>>;
  modelId: string;
}) {
  try {
    const providerResult = await getImageProviderForEdit({ modelId: params.modelId, channel: params.channel }).edit(params.providerInput);

    if (providerResult.images.length === 0) {
      throw new Error("PROVIDER_NO_IMAGE");
    }

    const assets = await uploadProviderImages({
      userId: params.userId,
      jobId: params.jobId,
      prompt: params.prompt,
      images: providerResult.images
    });

    if (assets.length === 0) {
      throw new Error("PROVIDER_NO_IMAGE");
    }

    await updateGenerationJob({
      id: params.jobId,
      userId: params.userId,
      status: "succeeded",
      providerJobId: providerResult.providerJobId,
      completedAt: new Date()
    });
  } catch (error) {
    await updateGenerationJob({
      id: params.jobId,
      userId: params.userId,
      status: "failed",
      errorMessage: getDatabaseErrorMessage(error),
      completedAt: new Date()
    }).catch(() => null);

    if (params.estimatedCostCents > 0) {
      await refundBalance({
        userId: params.userId,
        amountCents: params.estimatedCostCents,
        reason: "图片编辑失败自动退款",
        jobId: params.jobId
      }).catch(() => null);
    }
  }
}

export async function POST(request: Request) {
  let jobId: string | undefined;
  let userId: string | undefined;
  let estimatedCostCents = 0;
  let balanceSpent = false;

  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ error: "请先登录。" }, { status: 401 });
    }

    userId = user.id;
    const formData = await request.formData();
    const parsed = editGenerationSchema.parse({
      prompt: formValue(formData, "prompt"),
      model: formValue(formData, "model"),
      aspectRatio: formValue(formData, "aspectRatio"),
      quality: formValue(formData, "quality"),
      resolution: formValue(formData, "resolution"),
      outputFormat: formValue(formData, "outputFormat"),
      n: formValue(formData, "n")
    });

    await ensureProfileForUser(user);
    const enabledModel = await getEnabledModel(parsed.model, "image");
    const effectiveN = 1;
    await ensureSavedWorkCapacity(user.id, effectiveN);
    const sourceImages = await getUploadedImages(formData);

    estimatedCostCents = estimatePriceCentsFromMatrix({
      pricing: normalizePricingMatrix(enabledModel.edit_pricing),
      n: effectiveN,
      quality: parsed.quality,
      resolution: parsed.resolution
    });

    const job = await createGenerationJob({
      userId: user.id,
      input: { ...parsed, n: effectiveN, operation: "edit" },
      estimatedCostCents
    });

    jobId = job.id;

    await spendBalance({
      userId: user.id,
      amountCents: estimatedCostCents,
      reason: `图片编辑扣费：${parsed.model}`,
      jobId: job.id
    });
    balanceSpent = true;

    const runningJob = await updateGenerationJob({ id: job.id, userId: user.id, status: "running" });
    const channel = selectImageEditChannel(enabledModel.channels);

    if (!channel) {
      throw new Error("MODEL_NO_CHANNEL");
    }

    const providerInput: EditImageInput = {
      jobId: job.id,
      userId: user.id,
      prompt: parsed.prompt,
      model: enabledModel.api_model_name,
      n: effectiveN as 1 | 2 | 3 | 4,
      aspectRatio: parsed.aspectRatio,
      quality: parsed.quality,
      resolution: parsed.resolution,
      outputFormat: parsed.outputFormat,
      images: sourceImages
    };

    after(() => completeImageEditJob({
      userId: user.id,
      jobId: job.id,
      prompt: parsed.prompt,
      estimatedCostCents,
      providerInput,
      channel,
      modelId: parsed.model
    }));
    const [signedJob] = attachSignedUrls([runningJob]);

    return NextResponse.json({
      job: signedJob,
      assets: []
    });
  } catch (error) {
    if (jobId && userId) {
      await updateGenerationJob({
        id: jobId,
        userId,
        status: "failed",
        errorMessage: getDatabaseErrorMessage(error),
        completedAt: new Date()
      }).catch(() => null);

      if (balanceSpent && estimatedCostCents > 0) {
        await refundBalance({
          userId,
          amountCents: estimatedCostCents,
          reason: "图片编辑失败自动退款",
          jobId
        }).catch(() => null);
      }
    }

    return NextResponse.json({ error: getDatabaseErrorMessage(error) }, { status: 400 });
  }
}
